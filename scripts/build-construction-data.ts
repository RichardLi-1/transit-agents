// Downloads the open data the construction scout needs for the Ontario Line's Don
// Mills extension and writes it, made small, to services/api/assets/gis/, listed in
// datasets-construction.json with each one's publisher, licence and the day it was
// fetched, so every layer made from one cites it:
//
//   construction-osm.json.gz     OpenStreetMap, from Overpass: candidate land, places a
//                                site can't go, homes, schools, roads, water, rail and
//                                power lines within about 1.5 km of alignment option A
//   construction-trca.json.gz    TRCA's Regulated Area, clipped to the corridor
//   construction-ground.json.gz  NRCan CDEM ground levels every 25 m along option A
//
// Ported from municipal-agents' construction lens, which fetched the same kinds of data
// for Waterloo Region at build time.
//
// Usage: node scripts/build-construction-data.ts [--cache <dir>]
//   --cache  where downloads go, so a second run fetches nothing. Default: a temp folder.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { bboxClip } from "@turf/bbox-clip";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import { ONTARIO_OPTIONS } from "../clients/ontario-options.ts";
import { type Candidate, type CorridorGround, type CorridorOsm, type CorridorTrca, GROUND, GROUND_FILE, OSM, OSM_FILE, type ReceptorKind, TRCA, TRCA_FILE } from "../services/api/src/construction/data.ts";
import {
  chainages,

  type LngLat,
  pointAt,
  pointInPolygon,
  polygonAreaM2,
  projectOnLine,
  ringCentroid,
  round5,
  roundPt,
  simplify,
  simplifyRing,
} from "../services/api/src/construction/geo.ts";

const OUT = join(import.meta.dirname, "../services/api/assets/gis");
const argument = (name: string) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
};
const CACHE = argument("--cache") ?? join(tmpdir(), "transit-agents-construction");
const TODAY = new Date().toISOString().slice(0, 10);
const AGENT = "transit-agents-construction-scout/0.1 (research)";

// The corridor: alignment option A, the study's own, along Don Mills Road.
const option = ONTARIO_OPTIONS.find((o) => o.option?.letter === "A")?.option;
if (!option) throw new Error("No alignment option A in clients/ontario-options.ts");
const LINE = option.line as LngLat[];
// South, west, north, east, as Overpass takes a box: the line and about 1.5 km round it.
const BOX = { south: 43.712, west: -79.362, north: 43.785, east: -79.322 };
// Kept: what lies within these distances of the line, in metres.
const NEAR = 900;
const ROADS_NEAR = 2500;

const OVERPASS = "https://overpass-api.de/api/interpreter";
const b = `(${BOX.south},${BOX.west},${BOX.north},${BOX.east})`;
export const QUERY = `[out:json][timeout:180];
(
  way["amenity"="parking"]${b};
  relation["amenity"="parking"]${b};
  way["landuse"~"^(industrial|brownfield|commercial|retail|railway|greenfield|construction|grass|residential|cemetery|forest|meadow|recreation_ground)$"]${b};
  relation["landuse"~"^(industrial|brownfield|commercial|retail|residential)$"]${b};
  way["leisure"~"^(park|nature_reserve|playground|pitch|golf_course|garden|sports_centre)$"]${b};
  relation["leisure"~"^(park|nature_reserve|golf_course)$"]${b};
  way["natural"~"^(wetland|water|wood)$"]${b};
  relation["natural"~"^(wetland|water|wood)$"]${b};
  nwr["amenity"~"^(school|kindergarten|college|university|hospital|nursing_home|social_facility|childcare|place_of_worship)$"]${b};
  nwr["healthcare"="hospital"]${b};
  way["waterway"~"^(river|stream)$"]${b};
  way["railway"~"^(rail|subway|light_rail)$"]${b};
  way["power"="line"]${b};
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|motorway_link|trunk_link|primary_link|secondary_link)$"]${b};
  way["building"]${b};
);
out geom tags;`;

// TRCA's Regulated Area, as TRCA publishes it on ArcGIS Online.
const TRCA_LAYER = "https://services1.arcgis.com/d0ZCwU7eGKVeNiEE/arcgis/rest/services/TRCA_Regulation_Limit2/FeatureServer/0";
const TRCA_ITEM = "https://www.arcgis.com/home/item.html?id=77304275d0214ca99d146248f4b2baa5";
// NRCan's Canadian Digital Elevation Model, one point at a time.
const CDEM = "https://geogratis.gc.ca/services/elevation/cdem/altitude";
const SAMPLE_M = 25;

async function cached(file: string, fetchIt: () => Promise<string>): Promise<string> {
  mkdirSync(CACHE, { recursive: true });
  const path = join(CACHE, file);
  if (existsSync(path)) return readFileSync(path, "utf8");
  const text = await fetchIt();
  writeFileSync(path, text);
  return text;
}

async function overpass(): Promise<{ elements: OsmElement[]; osmBase: string; retrieved: string }> {
  const text = await cached("osm-corridor.json", async () => {
    const response = await fetch(OVERPASS, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": AGENT },
      body: new URLSearchParams({ data: QUERY }),
    });
    if (!response.ok) throw new Error(`Overpass: ${response.status}`);
    return response.text();
  });
  const data = JSON.parse(text) as { elements: OsmElement[]; osm3s?: { timestamp_osm_base?: string } };
  const osmBase = (data.osm3s?.timestamp_osm_base ?? TODAY).slice(0, 10);
  return { elements: data.elements, osmBase, retrieved: retrievedOf("osm-corridor.json") };
}

// The day a cached download was fetched, kept beside it.
function retrievedOf(file: string): string {
  const stamp = join(CACHE, `${file}.date`);
  if (!existsSync(stamp)) writeFileSync(stamp, TODAY);
  return readFileSync(stamp, "utf8").trim();
}

type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
};

type Shape = { id: string; tags: Record<string, string>; rings?: number[][][]; line?: LngLat[]; point?: LngLat };

const closed = (g: { lat: number; lon: number }[] | undefined) => !!g && g.length > 3 && g[0]?.lat === g.at(-1)?.lat && g[0]?.lon === g.at(-1)?.lon;

// Each element as a shape: a closed way or a relation's closed outer rings as areas,
// other ways as lines, nodes as points.
function shapesOf(elements: OsmElement[]): Shape[] {
  const out: Shape[] = [];
  for (const e of elements) {
    const tags = e.tags ?? {};
    const id = `${e.type}/${e.id}`;
    if (e.type === "node" && e.lat != null && e.lon != null) out.push({ id, tags, point: [e.lon, e.lat] });
    else if (e.type === "way" && e.geometry) {
      const pts = e.geometry.map((g) => [g.lon, g.lat] as LngLat);
      if (closed(e.geometry) && !tags.highway && !tags.waterway && !tags.railway && !tags.power) out.push({ id, tags, rings: [pts] });
      else out.push({ id, tags, line: pts });
    } else if (e.type === "relation" && e.members) {
      const ring = (m: { geometry?: { lat: number; lon: number }[] }) => (m.geometry ?? []).map((g) => [g.lon, g.lat]);
      const outers = e.members.filter((m) => m.role !== "inner" && closed(m.geometry)).map(ring);
      const inners = e.members.filter((m) => m.role === "inner" && closed(m.geometry)).map(ring);
      for (const o of outers) out.push({ id, tags, rings: [o, ...inners.filter((i) => pointInPolygon(i[0] as LngLat, [o]))] });
    }
  }
  return out;
}

// Land a work site could use. Not land under construction: it is usually someone
// else's project. Not underground, multi-storey or rooftop parking.
export function candidateUse(t: Record<string, string>): Candidate | null {
  if (t.building) return null;
  if (t.amenity === "parking") return /underground|multi-storey|rooftop|sheds|carports|garage_boxes/.test(t.parking ?? "") ? null : "parking";
  const use = t.landuse;
  return use && ["brownfield", "industrial", "commercial", "retail", "railway", "greenfield", "grass"].includes(use) ? (use as Candidate) : null;
}

// Where a work site can't go: parks and sports fields, water, woods and wetlands,
// cemeteries, homes, and the grounds of schools, hospitals and care homes.
export function excludedKind(t: Record<string, string>): string | null {
  if (/^(park|nature_reserve|playground|pitch|golf_course|garden|sports_centre)$/.test(t.leisure ?? "")) return "park or sports field";
  if (/^(wetland|water|wood)$/.test(t.natural ?? "") || /^(forest|meadow)$/.test(t.landuse ?? "")) return "water, woods or wetland";
  if (t.landuse === "cemetery") return "cemetery";
  if (t.landuse === "residential") return "homes";
  if (t.landuse === "recreation_ground") return "park or sports field";
  if (/^(school|kindergarten|college|university|hospital|nursing_home|childcare)$/.test(t.amenity ?? "") || t.healthcare === "hospital") return "school, hospital or care grounds";
  return null;
}

export function receptorKind(t: Record<string, string>): ReceptorKind | null {
  if (/^(school|kindergarten|childcare|college|university)$/.test(t.amenity ?? "")) return "school";
  if (t.amenity === "hospital" || t.healthcare === "hospital") return "hospital";
  if (t.amenity === "nursing_home" || (t.amenity === "social_facility" && /nursing|assisted|group_home/.test(t.social_facility ?? ""))) return "care home";
  if (t.amenity === "place_of_worship") return "place of worship";
  if (t.landuse === "residential") return "homes";
  if (/^(park|nature_reserve|playground|garden)$/.test(t.leisure ?? "")) return "park";
  return null;
}

const HOME_BUILDINGS = /^(house|residential|apartments|detached|semidetached_house|terrace|dormitory|bungalow)$/;
const ROAD_CLASSES = /^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|residential|unclassified)$/;

const nearLine = (p: LngLat, within: number) => projectOnLine(p, LINE).distanceM <= within;
const anyNear = (points: number[][], within: number) => points.some((p, i) => i % 4 === 0 && nearLine(p as LngLat, within));
const ringsRounded = (rings: number[][][]) => rings.map((ring) => simplifyRing(ring as LngLat[], 0.8).map(roundPt));
const lineRounded = (line: LngLat[], tol = 1.5) => simplify(line, tol).map((p) => [round6(p[0]), round6(p[1])] as LngLat);
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

function buildOsm(elements: OsmElement[], osmBase: string, retrieved: string): CorridorOsm {
  const shapes = shapesOf(elements);
  const buildings = shapes.filter((s) => s.rings && s.tags.building);
  const powerLines = shapes.filter((s) => s.line && s.tags.power === "line");
  const centre = (s: Shape) => (s.point ?? (s.rings ? ringCentroid(s.rings[0] ?? []) : (s.line?.[0] as LngLat)));

  const candidates: CorridorOsm["candidates"] = [];
  for (const s of shapes) {
    if (!s.rings) continue;
    const use = candidateUse(s.tags);
    if (!use) continue;
    const area = polygonAreaM2(s.rings);
    if (area < 1500 || !anyNear(s.rings[0] ?? [], NEAR)) continue;
    const built = buildings.filter((x) => pointInPolygon(ringCentroid(x.rings?.[0] ?? []), s.rings as number[][][])).reduce((a, x) => a + polygonAreaM2(x.rings ?? []), 0);
    // Open land a power line crosses is a hydro corridor.
    const hydro = (use === "grass" || use === "greenfield") && powerLines.some((p) => (p.line ?? []).some((q) => pointInPolygon(q, s.rings as number[][][])));
    candidates.push({ id: s.id, use: hydro ? "hydro" : use, rings: ringsRounded(s.rings), builtM2: Math.round(built), ...(hydro ? { hydro: true } : {}) });
  }

  const excluded: CorridorOsm["excluded"] = [];
  for (const s of shapes) {
    const kind = s.rings ? excludedKind(s.tags) : null;
    if (!kind || !s.rings || !anyNear(s.rings[0] ?? [], NEAR + 300)) continue;
    excluded.push({ id: s.id, kind, rings: ringsRounded(s.rings) });
  }

  const receptors: CorridorOsm["receptors"] = [];
  for (const s of shapes) {
    const kind = receptorKind(s.tags);
    if (!kind) continue;
    const point = centre(s);
    if (!point || !(s.rings ? anyNear(s.rings[0] ?? [], NEAR + 300) : nearLine(point, NEAR + 300))) continue;
    // A public place keeps its name; a school, home or business never does.
    const name = kind === "park" ? s.tags.name : undefined;
    receptors.push({ id: s.id, kind, ...(name ? { name } : {}), point: roundPt(point), ...(s.rings ? { rings: ringsRounded(s.rings) } : {}) });
  }

  const homes = buildings
    .filter((s) => HOME_BUILDINGS.test(s.tags.building ?? ""))
    .map((s) => roundPt(ringCentroid(s.rings?.[0] ?? [])))
    .filter((p) => nearLine(p, NEAR + 300));

  const roads: CorridorOsm["roads"] = shapes
    .filter((s) => s.line && ROAD_CLASSES.test(s.tags.highway ?? "") && anyNear(s.line, ROADS_NEAR))
    .map((s) => ({
      id: s.id,
      highway: s.tags.highway as string,
      ...(s.tags.name ? { name: s.tags.name } : {}),
      ...(s.tags.ref ? { ref: s.tags.ref } : {}),
      // Every vertex kept, to six places, so ways that meet share a point to route through.
      line: (s.line as LngLat[]).map((p) => [round6(p[0]), round6(p[1])] as LngLat),
    }));

  const water: CorridorOsm["water"] = [];
  for (const s of shapes) {
    const kind = s.tags.waterway === "river" ? "river" : s.tags.waterway === "stream" ? "stream" : s.tags.natural === "water" ? "water" : null;
    if (!kind) continue;
    if (s.line && anyNear(s.line, NEAR + 300)) water.push({ id: s.id, kind, ...(s.tags.name ? { name: s.tags.name } : {}), line: lineRounded(s.line) });
    else if (s.rings && anyNear(s.rings[0] ?? [], NEAR + 300)) water.push({ id: s.id, kind, ...(s.tags.name ? { name: s.tags.name } : {}), rings: ringsRounded(s.rings) });
  }
  const rail = shapes
    .filter((s) => s.line && /^(rail|subway|light_rail)$/.test(s.tags.railway ?? "") && anyNear(s.line, NEAR + 300))
    .map((s) => ({ id: s.id, ...(s.tags.name ? { name: s.tags.name } : {}), ...(s.tags.operator ? { operator: s.tags.operator } : {}), line: lineRounded(s.line as LngLat[]) }));
  const power = powerLines
    .filter((s) => anyNear(s.line ?? [], NEAR + 300))
    .map((s) => ({ id: s.id, ...(s.tags.operator ? { operator: s.tags.operator } : {}), ...(s.tags.ref ? { ref: s.tags.ref } : {}), line: lineRounded(s.line as LngLat[]) }));

  return { retrieved, osmBase, candidates, excluded, receptors, homes, roads, water, rail, power };
}

async function trca(): Promise<CorridorTrca> {
  const query = new URLSearchParams({
    where: "1=1",
    geometry: `${BOX.west},${BOX.south},${BOX.east},${BOX.north}`,
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "OBJECTID",
    outSR: "4326",
    maxAllowableOffset: "0.00002",
    geometryPrecision: "6",
    f: "geojson",
  });
  const text = await cached("trca-regulated.geojson", async () => {
    const response = await fetch(`${TRCA_LAYER}/query?${query}`, { headers: { "user-agent": AGENT } });
    if (!response.ok) throw new Error(`TRCA: ${response.status}`);
    return response.text();
  });
  const item = await cached("trca-item.json", async () => (await fetch(`https://www.arcgis.com/sharing/rest/content/items/77304275d0214ca99d146248f4b2baa5?f=json`)).text());
  const updated = new Date(Number((JSON.parse(item) as { modified?: number }).modified ?? Date.now())).toISOString().slice(0, 10);
  const { features } = JSON.parse(text) as { features: Feature<Polygon | MultiPolygon>[] };
  const areas: number[][][][] = [];
  for (const f of features) {
    const clipped = bboxClip(f, [BOX.west, BOX.south, BOX.east, BOX.north]).geometry as Polygon | MultiPolygon;
    const polygons: number[][][][] = clipped.type === "Polygon" ? [clipped.coordinates] : clipped.coordinates;
    for (const rings of polygons) {
      const kept = rings.filter((r) => r.length >= 4).map((r) => simplifyRing(r as LngLat[], 1.5).map(roundPt));
      if (kept.length && polygonAreaM2(kept) > 50) areas.push(kept);
    }
  }
  return { retrieved: retrievedOf("trca-regulated.geojson"), updated, areas };
}

async function ground(): Promise<CorridorGround> {
  const ch = chainages(LINE);
  const total = ch.at(-1) ?? 0;
  const points: LngLat[] = [];
  for (let c = 0; c < total; c += SAMPLE_M) points.push(roundPt(pointAt(LINE, c).point));
  points.push(roundPt(LINE.at(-1) as LngLat));
  const file = join(CACHE, "cdem.json");
  const cache: Record<string, number> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const key = (p: LngLat) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  const todo = points.filter((p) => cache[key(p)] === undefined);
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(
      todo.slice(i, i + 4).map(async (p) => {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const response = await fetch(`${CDEM}?lat=${p[1].toFixed(6)}&lon=${p[0].toFixed(6)}`, { headers: { "user-agent": AGENT } });
            const data = (await response.json()) as { altitude: number | null };
            if (typeof data.altitude === "number") {
              cache[key(p)] = data.altitude;
              return;
            }
          } catch {
            // tried again below
          }
          await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
        }
      }),
    );
    writeFileSync(file, JSON.stringify(cache));
  }
  const samples = points.map((p): [number, number, number] => {
    const altitude = cache[key(p)];
    if (altitude === undefined) throw new Error(`No CDEM elevation for ${key(p)}`);
    return [round5(p[0]), round5(p[1]), altitude];
  });
  return { retrieved: retrievedOf("cdem.json"), line: LINE.map((p) => [round6(p[0]), round6(p[1])] as [number, number]), samples };
}

const gz = (value: unknown) => gzipSync(Buffer.from(JSON.stringify(value)), { level: 9 });

const osmRaw = await overpass();
const osm = buildOsm(osmRaw.elements, osmRaw.osmBase, osmRaw.retrieved);
const regulated = await trca();
const levels = await ground();

writeFileSync(join(OUT, OSM_FILE), gz(osm));
writeFileSync(join(OUT, TRCA_FILE), gz(regulated));
writeFileSync(join(OUT, GROUND_FILE), gz(levels));

const length = Math.round(chainages(LINE).at(-1) ?? 0);
const coverage = "within about 1 km of alignment option A, Don Mills Road from Don Valley station (Science Centre) to Don Mills station on Line 4";
const bbox: [number, number, number, number] = [BOX.west, BOX.south, BOX.east, BOX.north];
const datasets = [
  {
    id: OSM,
    title: "OpenStreetMap features, Don Mills extension corridor",
    publisher: "OpenStreetMap contributors, via the Overpass API",
    licence: "Open Database Licence (ODbL) 1.0",
    licenceUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
    url: "https://www.openstreetmap.org/copyright",
    retrieved: osm.retrieved,
    file: OSM_FILE,
    kind: "polygons",
    coverage,
    notes:
      `OpenStreetMap as of ${osm.osmBase}, clipped to the corridor: ${osm.candidates.length} pieces of land a work site could use (surface parking, industrial, commercial, retail, railway, vacant and open land, and hydro corridors, each with the building footprint on it), ` +
      `${osm.excluded.length} places a site can't go (parks, sports fields, woods, water, cemeteries, homes, and school, hospital and care grounds), ${osm.receptors.length} schools, hospitals, care homes, places of worship, parks and residential areas, ${osm.homes.length} houses and apartment buildings, ` +
      `${osm.roads.length} roads, ${osm.water.length} rivers, streams and ponds, ${osm.rail.length} rail lines and ${osm.power.length} power lines. Volunteers map OpenStreetMap: tags can be missing or out of date, and it says nothing of who owns land. © OpenStreetMap contributors.`,
    bbox,
  },
  {
    id: TRCA,
    title: "TRCA Regulated Area, Don Mills extension corridor",
    publisher: "Toronto and Region Conservation Authority (TRCA)",
    licence: "TRCA Open Data Licence v1.0",
    licenceUrl: TRCA_ITEM,
    url: TRCA_ITEM,
    retrieved: regulated.retrieved,
    file: TRCA_FILE,
    kind: "polygons",
    coverage: "the Don Mills extension corridor only",
    notes:
      `${regulated.areas.length} pieces of TRCA's mapped Regulated Area (updated ${regulated.updated}) clipped to the corridor, simplified to about 1.5 m. TRCA says boundary lines are a conceptual representation of its Regulation limit, not a precise delineation, that not all regulated areas may be mapped, and that a feature or hazard need not be mapped to be regulated (Conservation Authorities Act, O. Reg. 41/24). Confirm with TRCA.`,
    bbox,
  },
  {
    id: GROUND,
    title: "Canadian Digital Elevation Model, ground levels along the Don Mills extension",
    publisher: "Natural Resources Canada",
    licence: "Open Government Licence – Canada",
    licenceUrl: "https://open.canada.ca/en/open-government-licence-canada",
    url: "https://open.canada.ca/data/en/dataset/7f245e4d-76c2-4caa-951a-45d1d2051333",
    retrieved: levels.retrieved,
    file: GROUND_FILE,
    kind: "points",
    coverage: `along alignment option A only (${(length / 1000).toFixed(1)} km)`,
    notes: `${levels.samples.length} ground levels every ${SAMPLE_M} m along option A, from NRCan's CDEM altitude service (${CDEM}), in metres above sea level. The model's cells are about 20 m, so a valley's floor and a river's bed are smoothed: the scout assumes a riverbed below what it shows.`,
    bbox,
  },
];
writeFileSync(join(OUT, "datasets-construction.json"), `${JSON.stringify(datasets, null, 2)}\n`);
console.log(
  `OSM: ${osm.candidates.length} candidates, ${osm.excluded.length} excluded, ${osm.receptors.length} receptors, ${osm.homes.length} homes, ${osm.roads.length} roads; ` +
    `TRCA: ${regulated.areas.length} areas; ground: ${levels.samples.length} samples, ${Math.min(...levels.samples.map((s) => s[2]))}-${Math.max(...levels.samples.map((s) => s[2]))} m`,
);

