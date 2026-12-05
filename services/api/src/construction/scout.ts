// Scout candidate work sites for a tunnel's launch portal, its reception shaft and
// laydown yards along a line, from OpenStreetMap, the City's green spaces and Heritage
// Register, and TRCA's Regulated Area. Scenario only: the scout ranks, people choose.
// Ported from municipal-agents' construction lens (lenses/construction/scout.ts),
// with Toronto's data and a sixth factor for TRCA's Regulated Area and heritage.
import type { Candidate, CorridorOsm, ReceptorKind } from "./data.ts";
import { distM, distToPolygon, type LngLat, pointInPolygon, polygonAreaM2, projectOnLine, ramp, ringCentroid, roundPt } from "./geo.ts";

export type Role = "launch" | "reception" | "laydown";

export type Site = {
  id: string;
  name: string;
  role: Role;
  // Its rank among the candidates for its role, 1 the highest.
  rank: number;
  location: LngLat;
  rings: number[][][];
  // Open ground: the land less the buildings on it.
  areaM2: number;
  landUse: Candidate;
  distanceToLineM: number;
  chainageM: number;
  nearestSensitive?: { kind: ReceptorKind | "heritage property"; name?: string; distanceM: number };
  truckAccess?: { road: string; distanceM: number };
  regulatedShare: number;
  heritageNear: number;
  factors: Factors;
  score: number;
  reasons: string[];
  concerns: string[];
};

// The scoring rule: weights sum to 100, each factor runs 0 to 1 and is stated in words.
export const WEIGHTS = { area: 25, line: 20, receptors: 20, trucks: 15, landUse: 10, environment: 10 } as const;
export type Factors = Record<keyof typeof WEIGHTS, number>;

export const WEIGHT_LABELS: { key: keyof typeof WEIGHTS; label: string }[] = [
  { key: "area", label: "Open ground fits the role: a launch site about 1.5 ha, a reception shaft 0.45 ha, a laydown yard 0.3 ha (none below 0.4, 0.15 and 0.1 ha)" },
  { key: "line", label: "Close to the line, where the portal or shaft would go (full marks within 30 m, none beyond 400 m)" },
  { key: "receptors", label: "Away from homes, schools, care homes, hospitals, places of worship and parks (none within 30 m, full marks beyond 250 m)" },
  { key: "trucks", label: "Truck access: distance to an arterial road or a highway (full marks within 100 m, none beyond 1 km)" },
  { key: "landUse", label: "How easily the land could be used for a few years (vacant land and surface parking easiest; active businesses hardest)" },
  { key: "environment", label: "Outside TRCA's Regulated Area, and no heritage property on or beside it" },
];

// Open ground each role needs, m²: [nothing below, full marks from]. municipal-agents'
// stated assumption; the Ontario Line's EIAR names its staging areas but gives no sizes.
export const AREA_NEED: Record<Role, [number, number]> = {
  launch: [4000, 15000],
  reception: [1500, 4500],
  laydown: [1000, 3000],
};

// How easy the land is to use for a few years, 0 to 1, and why.
export const LAND_USE_EASE: Record<Candidate, [number, string]> = {
  brownfield: [1, "vacant former industrial land"],
  parking: [0.85, "paved surface parking with no building on it"],
  greenfield: [0.65, "undeveloped land"],
  grass: [0.6, "open grassed land"],
  hydro: [0.55, "a hydro corridor: open land under power lines"],
  railway: [0.5, "railway land: needs the railway's agreement"],
  industrial: [0.45, "industrial land that may hold an active business"],
  commercial: [0.35, "commercial land with active businesses"],
  retail: [0.35, "retail land with active stores"],
};

// Generic words for each kind of land: a site is never named after a business or owner.
export const USE_WORDS: Record<Candidate, string> = {
  parking: "Surface parking lot",
  brownfield: "Vacant former industrial land",
  industrial: "Industrial land",
  commercial: "Commercial land",
  retail: "Retail land",
  railway: "Railway land",
  greenfield: "Undeveloped land",
  grass: "Open grassed land",
  hydro: "Hydro corridor",
};

export const ROLE_WORDS: Record<Role, string> = { launch: "Launch site", reception: "Reception site", laydown: "Laydown yard" };

const STREET_ABBR: [RegExp, string][] = [
  [/\bStreet\b/g, "St"],
  [/\bRoad\b/g, "Rd"],
  [/\bDrive\b/g, "Dr"],
  [/\bAvenue\b/g, "Ave"],
  [/\bBoulevard\b/g, "Blvd"],
  [/\bParkway\b/g, "Pkwy"],
  [/\bCrescent\b/g, "Cres"],
  [/\bCourt\b/g, "Crt"],
  [/\bPlace\b/g, "Pl"],
  [/\bEast$/, "E"],
  [/\bWest$/, "W"],
  [/\bNorth$/, "N"],
  [/\bSouth$/, "S"],
];

export const abbreviateStreet = (name: string) => STREET_ABBR.reduce((s, [re, to]) => s.replace(re, to), name);

export const areaFit = (role: Role, openM2: number) => ramp(openM2, AREA_NEED[role][0], AREA_NEED[role][1]);

export function scoreOf(f: Factors): number {
  return Math.round((Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).reduce((sum, key) => sum + WEIGHTS[key] * f[key], 0));
}

// Regulated share 0 to 1; heritage properties within 30 m of the site.
export function environmentFactor(regulatedShare: number, heritageNear: number): number {
  return Math.max(0, 1 - regulatedShare) * (heritageNear > 0 ? 0.5 : 1);
}

export function factorsFor(role: Role, use: Candidate, openM2: number, lineM: number, receptorM: number, truckM: number, regulatedShare = 0, heritageNear = 0): Factors {
  return {
    area: areaFit(role, openM2),
    line: ramp(lineM, 400, 30),
    receptors: ramp(receptorM, 30, 250),
    trucks: ramp(truckM, 1000, 100),
    landUse: LAND_USE_EASE[use][0],
    environment: environmentFactor(regulatedShare, heritageNear),
  };
}

// Truck roads: an arterial or a highway, as OpenStreetMap classes them.
export const TRUCK_ROADS = /^(motorway|trunk|primary|secondary|motorway_link|trunk_link|primary_link|secondary_link)$/;

export type ScoutInput = {
  // The whole line, for distances, and where along it each role's sites are looked for.
  line: LngLat[];
  windows: Record<Role, [number, number]>;
  osm: CorridorOsm;
  // The City's green spaces and its Heritage Register, and TRCA's Regulated Area.
  greenSpaces: { name?: string; rings: number[][][] }[];
  heritage: LngLat[];
  regulated: number[][][][];
  // How far from the line to look, metres.
  bufferM?: number;
};

const fmtM = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
const fmtHa = (m2: number) => `${(m2 / 10000).toFixed(1)} ha`;

// The nearest distance between a site's ring and a shape, metres: vertex to polygon both ways.
function ringDistance(ring: number[][], shape: { point?: LngLat; rings?: number[][][]; line?: LngLat[] }): number {
  if (shape.rings) {
    let d = Infinity;
    for (const p of ring) d = Math.min(d, distToPolygon(p as LngLat, shape.rings));
    for (const p of shape.rings[0] ?? []) d = Math.min(d, distToPolygon(p as LngLat, [ring]));
    return d;
  }
  if (shape.line) {
    let d = Infinity;
    for (const p of shape.line) d = Math.min(d, distToPolygon(p, [ring]));
    for (const p of ring) d = Math.min(d, projectOnLine(p as LngLat, shape.line).distanceM);
    return d;
  }
  return shape.point ? distToPolygon(shape.point, [ring]) : Infinity;
}

// How much of a polygon lies inside any of some areas, 0 to 1, by sampling a grid of
// about 400 points over it: within a few percent, which is all a score needs.
export function shareInside(rings: number[][][], areas: number[][][][]): number {
  const ring = rings[0] ?? [];
  const xs = ring.map((p) => p[0] as number);
  const ys = ring.map((p) => p[1] as number);
  const [w, e, s, n] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const near = areas.filter((a) => (a[0] ?? []).some((p) => (p[0] as number) >= w - 0.01 && (p[0] as number) <= e + 0.01 && (p[1] as number) >= s - 0.01 && (p[1] as number) <= n + 0.01));
  if (!near.length) return 0;
  let inside = 0;
  let total = 0;
  const steps = 20;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      const p: LngLat = [w + ((i + 0.5) / steps) * (e - w), s + ((j + 0.5) / steps) * (n - s)];
      if (!pointInPolygon(p, rings)) continue;
      total++;
      if (near.some((a) => pointInPolygon(p, a))) inside++;
    }
  }
  return total ? inside / total : 0;
}

const nearRef = (shape: { point?: LngLat; rings?: number[][][]; line?: LngLat[] }): LngLat =>
  shape.point ?? ((shape.rings?.[0]?.[0] ?? shape.line?.[0] ?? [0, 0]) as LngLat);

// Rank candidate sites along the line. The same input gives the same sites, in the same order.
export function scoutSites(input: ScoutInput): Site[] {
  const { line, osm } = input;
  const buffer = input.bufferM ?? 400;
  const trucks = osm.roads.filter((r) => TRUCK_ROADS.test(r.highway));
  const named = osm.roads.filter((r) => r.name && !/^motorway|_link$/.test(r.highway));
  const water = osm.water.filter((w) => w.kind === "river" && w.line);

  // Retail or commercial land holding a parking lot: the lot stands for the part a site could use.
  const lots = osm.candidates.filter((c) => c.use === "parking").map((c) => ringCentroid(c.rings[0] ?? []));
  const candidates = osm.candidates.filter((c) => !(["retail", "commercial"].includes(c.use) && lots.some((l) => pointInPolygon(l, c.rings))));

  const sites: Omit<Site, "rank">[] = [];
  for (const c of candidates) {
    const ring = c.rings[0] ?? [];
    const area = polygonAreaM2(c.rings);
    if (area < 1500) continue;
    const centre = ringCentroid(ring);
    // A site whose centre is in a park, a green space, homes, water or school grounds is ruled out.
    if (osm.excluded.some((x) => x.id !== c.id && pointInPolygon(centre, x.rings))) continue;
    if (input.greenSpaces.some((g) => pointInPolygon(centre, g.rings))) continue;
    let toLine = Infinity;
    for (const p of ring) toLine = Math.min(toLine, projectOnLine(p as LngLat, line).distanceM);
    for (const p of line) if (pointInPolygon(p, c.rings)) toLine = 0;
    if (toLine > buffer) continue;
    const chainage = projectOnLine(centre, line).chainageM;
    const role = (Object.keys(input.windows) as Role[]).find((r) => chainage >= input.windows[r][0] && chainage <= input.windows[r][1]);
    if (!role) continue;

    const open = Math.max(0, area - c.builtM2);
    let rec: Site["nearestSensitive"];
    for (const r of osm.receptors) {
      if (r.id === c.id || distM(centre, r.point) > 1500) continue;
      const d = ringDistance(ring, r);
      if (!rec || d < rec.distanceM) rec = { kind: r.kind, ...(r.name ? { name: r.name } : {}), distanceM: Math.round(d) };
    }
    for (const home of osm.homes) {
      if (distM(centre, home) > 1000) continue;
      const d = distToPolygon(home, c.rings);
      if (!rec || d < rec.distanceM) rec = { kind: "homes", distanceM: Math.round(d) };
    }
    let heritageNear = 0;
    for (const h of input.heritage) {
      if (distM(centre, h) > 1500) continue;
      const d = distToPolygon(h, c.rings);
      if (d <= 30) heritageNear++;
      if (!rec || d < rec.distanceM) rec = { kind: "heritage property", distanceM: Math.round(d) };
    }
    let truck: Site["truckAccess"];
    for (const t of trucks) {
      if (distM(centre, nearRef(t)) > 4000) continue;
      const d = ringDistance(ring, t);
      const road = t.highway.startsWith("motorway") ? (t.ref ? `Highway ${t.ref}` : (t.name ?? "a highway")) : (t.name ?? "an arterial road");
      if (!truck || d < truck.distanceM) truck = { road, distanceM: Math.round(d) };
    }
    const regulatedShare = shareInside(c.rings, input.regulated);

    // Named by land use and the nearest public streets only: never a business or owner.
    const streets = new Map<string, number>();
    for (const r of named) {
      if (distM(centre, nearRef(r)) > 2500) continue;
      const d = ringDistance(ring, r);
      const n = abbreviateStreet(r.name as string);
      if (d <= 300 && d < (streets.get(n) ?? Infinity)) streets.set(n, d);
    }
    const [street, cross] = [...streets.entries()].sort((p, q) => p[1] - q[1] || p[0].localeCompare(q[0])).map(([n]) => n);

    const factors = factorsFor(role, c.use, open, toLine, rec?.distanceM ?? 1000, truck?.distanceM ?? 5000, regulatedShare, heritageNear);
    const score = scoreOf(factors);
    const reasons: string[] = [];
    const concerns: string[] = [];
    const [lo, hi] = AREA_NEED[role];
    const what = role === "launch" ? "a launch site (portal, segment stockpile, spoil bays, gantry crane)" : role === "reception" ? "a reception shaft, where the machines come out" : "a laydown yard";
    if (factors.area >= 1) reasons.push(`About ${fmtHa(open)} of open ground: enough for ${what}.`);
    else if (open >= (lo + hi) / 2) concerns.push(`About ${fmtHa(open)} of open ground: tight for ${what}, which would want ${fmtHa(hi)} or more, so a second yard may be needed.`);
    else concerns.push(`Only about ${fmtHa(open)} of open ground: too small on its own for ${what} (about ${fmtHa(hi)}). It would need a second yard.`);
    if (toLine <= 30) reasons.push("Touches the line, so the portal or shaft could sit right beside it.");
    else if (toLine <= 150) reasons.push(`${fmtM(toLine)} from the line: the shaft would sit on the line next to it, with a short haul between.`);
    else concerns.push(`${fmtM(toLine)} from the line: the shaft would need its own space on the line, with this land as a yard.`);
    if (rec) {
      const who = rec.kind === "homes" ? "homes are" : `${rec.kind}${rec.name ? ` (${rec.name})` : ""} is`;
      const fix = rec.kind === "park" ? "dust control and keeping paths open" : rec.kind === "heritage property" ? "vibration limits and monitoring at the property" : "noise walls, limits on work hours, and vibration monitoring";
      if (rec.distanceM >= 250) reasons.push(`The nearest ${who} ${fmtM(rec.distanceM)} away.`);
      else concerns.push(`The nearest ${who} ${fmtM(rec.distanceM)} away: ${fix}.`);
    }
    if (truck && truck.distanceM <= 300) reasons.push(`${fmtM(truck.distanceM)} to ${truck.road} for trucks.`);
    else if (truck) concerns.push(`${fmtM(truck.distanceM)} to the nearest arterial road or highway (${truck.road}): trucks would use smaller streets for that stretch.`);
    reasons.push(`Land use: ${LAND_USE_EASE[c.use][1]}.`);
    if (area > 50000 && c.use !== "parking") concerns.push(`A large ${USE_WORDS[c.use].toLowerCase()} area of ${fmtHa(area)}, likely several properties: a site would take part of it, from one owner.`);
    if (c.use === "parking") concerns.push("Parking used by the businesses or homes around it: it needs the owner's agreement, and a plan for the lost spaces for several years.");
    if (["industrial", "brownfield", "railway"].includes(c.use)) concerns.push("Past industrial or rail use: test the soil for contamination (Phase One and Two Environmental Site Assessments).");
    if (["commercial", "retail", "industrial"].includes(c.use)) concerns.push("Active businesses may be on site: the land would have to be leased or bought.");
    if (c.use === "hydro") concerns.push("Power lines overhead: Hydro One's agreement, and limits on crane work under the lines.");
    if (regulatedShare > 0.02) concerns.push(`About ${Math.round(regulatedShare * 100)}% of it is in TRCA's mapped Regulated Area: a TRCA permit (O. Reg. 41/24), and flood and erosion hazards to check.`);
    if (heritageNear) concerns.push(`${heritageNear === 1 ? "A property" : `${heritageNear} properties`} on the City's Heritage Register on or beside it: Heritage Planning would need to be consulted.`);
    let river: { name: string; d: number } | undefined;
    for (const w of water) {
      if (distM(centre, nearRef(w)) > 3000) continue;
      const d = ringDistance(ring, w);
      if (d < 300 && (!river || d < river.d)) river = { name: w.name ?? "river", d };
    }
    if (river) concerns.push(`${fmtM(river.d)} from the ${river.name}: silt fences, spill control and treated discharge of pumped water.`);
    concerns.push("Check buried utilities, who owns the land, and the soil and groundwater from boreholes before relying on it.");

    sites.push({
      id: `site-${c.id.replace("/", "-")}`,
      name: `${USE_WORDS[c.use]}${street ? ` off ${street}` : ""}${cross ? ` near ${cross}` : ""}`,
      role,
      location: roundPt(centre),
      rings: c.rings,
      areaM2: Math.round(open),
      landUse: c.use,
      distanceToLineM: Math.round(toLine),
      chainageM: Math.round(chainage),
      ...(rec ? { nearestSensitive: rec } : {}),
      ...(truck ? { truckAccess: truck } : {}),
      regulatedShare: Math.round(regulatedShare * 100) / 100,
      heritageNear,
      factors,
      score,
      reasons,
      concerns,
    });
  }
  // Ranked within each role: launch sites, then reception, then laydown.
  const order: Record<Role, number> = { launch: 0, reception: 1, laydown: 2 };
  sites.sort((a, b) => order[a.role] - order[b.role] || b.score - a.score || a.id.localeCompare(b.id));
  const seen: Record<Role, number> = { launch: 0, reception: 0, laydown: 0 };
  return numberDuplicates(sites.map((s) => ({ ...s, rank: ++seen[s.role] })));
}

// The same generic name twice: number them in list order ("(lot 1)", "(lot 2)").
export function numberDuplicates<T extends { name: string }>(sites: T[]): T[] {
  const count = new Map<string, number>();
  for (const s of sites) count.set(s.name, (count.get(s.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return sites.map((s) => {
    if ((count.get(s.name) ?? 0) < 2) return s;
    const k = (seen.get(s.name) ?? 0) + 1;
    seen.set(s.name, k);
    return { ...s, name: `${s.name} (lot ${k})` };
  });
}

// A site's name inside a sentence: "a surface parking lot off ...".
export function sitePhrase(name: string): string {
  const base = name.replace(/ \(lot \d+\)$/, "");
  const lower = `${base[0]?.toLowerCase() ?? ""}${base.slice(1)}`;
  return /^(surface parking lot|hydro corridor)/.test(lower) ? `a ${lower}` : lower;
}
