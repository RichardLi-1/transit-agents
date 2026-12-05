// The construction scout's scenario for the Ontario Line's Don Mills extension: where
// a tunnel's launch portal, reception shaft and yards could go along alignment option
// A, where the twin bores, boreholes and cross-passages would go, the steps of the work
// and what people nearby would notice. Computed from committed open data, so the same
// line always gives the same scenario. Ported from municipal-agents' construction lens
// (lenses/construction/build.ts), which built one for Waterloo Region's ION Stage 2.
//
// It is an illustrative scenario, never a plan: nobody has proposed this tunnel, and
// the scout ranks sites by a stated rule but never picks one.
import type { Feature, FeatureCollection, Point, Polygon, MultiPolygon } from "geojson";
import { type Gis, GisError, type Made, type Total } from "../gis.ts";
import { type CorridorGround, type CorridorOsm, type CorridorTrca, GROUND, GROUND_FILE, OSM, OSM_FILE, TRCA, TRCA_FILE } from "./data.ts";
import { chainages, distM, type LngLat, pointAt, projectOnLine, rectangle, roundGeometry, roundPt, segmentHit, simplify, sliceLine } from "./geo.ts";
import { type Crossing, layoutTunnel, type Layout, RULES } from "./layout.ts";
import { AREA_NEED, ROLE_WORDS, type Role, scoutSites, type Site, sitePhrase, TRUCK_ROADS, WEIGHT_LABELS, WEIGHTS } from "./scout.ts";
import { buildSteps, EIAR, highway, listOf, NOISE, NOISE_BYLAW, type Part, PARTS, SPOIL, spoilPlan, type Step, the } from "./steps.ts";

export const LABEL = "Illustrative scenario: not a Metrolinx or City of Toronto plan";
export const PDBC = "ontario-line-pdbc-2020";
export const IBC = "ontario-line-ibc-2019";

// Where the tunnel starts and stops along the line (assumptions). North of Science
// Centre the Ontario Line runs on an elevated guideway with a tail track: about 600 m
// lets the line come down about 24 m at the 4% grade assumed. The reception shaft
// stops 200 m short of Don Mills station, so it doesn't undermine Line 4's station box.
export const SECTION = { startM: 600, endBeforeM: 200 } as const;

// How many of each role's candidates the map and the answer show.
const SHOWN: Record<Role, number> = { launch: 5, reception: 5, laydown: 3 };

// The layers' colours: mid-tones that read on both the light and the dark map.
export const COLORS: Record<Part, string> = {
  sites: "#d97706",
  bores: "#2563eb",
  shafts: "#7c3aed",
  boreholes: "#ea580c",
  "cross-passages": "#475569",
  trucks: "#0f766e",
  receptors: "#dc2626",
};
// A site's own colour by its score: high, middling, low.
export const scoreColor = (score: number) => (score >= 70 ? "#2f9e6a" : score >= 55 ? "#d9922e" : "#a8906f");

export const TITLES: Record<Part, string> = {
  sites: "Candidate work sites, ranked (scenario)",
  bores: "Twin bores (scenario)",
  shafts: "Launch portal and reception shaft (scenario)",
  boreholes: "Geotechnical boreholes (scenario)",
  "cross-passages": "Cross-passages (scenario)",
  trucks: "Truck routes to a highway (scenario)",
  receptors: "Homes, schools and others near the work (scenario)",
};

export type Scenario = {
  label: string;
  title: string;
  basis: string;
  option: string;
  method: "tbm-twin-bore";
  alignmentSource: string;
  lengthM: number;
  section: { fromM: number; toM: number; line: LngLat[] };
  weights: { label: string; weight: number }[];
  sites: Omit<Site, "rings">[];
  proposed: { launch: string; reception: string };
  candidates: Record<Role, number>;
  crossings: (Crossing & { at: LngLat })[];
  layout: Omit<Layout, "bores"> & { bores: (Omit<Layout["bores"][number], "line"> & { diameterM: number })[] };
  spoil: ReturnType<typeof spoilPlan> & { assumptions: typeof SPOIL };
  trucks: { from: string; roads: string[]; highway: string; lengthM: number }[];
  steps: Step[];
  limits: string[];
  references: string[];
  layers: Record<Part, Made & { title: string; color: string }>;
  record: Record<Part, string[]>;
};

type Option = { letter: string; line: LngLat[] };

// The study whose line the scout's data was sampled along.
export const LINE = "ontario-line-don-mills";

// What a study needs: its alignment option A, on the corridor the scout's data covers.
// A study opened on the extension's line without its options gets option A as the
// scout's data has it, the line its ground levels were sampled on.
export function optionA(gis: Gis, study: { line?: string; findings: { option?: { letter: string; line: [number, number][] } }[] }): Option {
  const found = study.findings.find((f) => f.option?.letter === "A")?.option;
  if (!found && study.line === LINE) return { letter: "A", line: gis.read<CorridorGround>(GROUND_FILE).line.map(([lon, lat]) => [lon, lat] as LngLat) };
  if (!found) {
    throw new GisError(
      "no_alignment",
      "The construction scout works on the study's alignment option A, the Ontario Line's Don Mills extension along Don Mills Road. This study has no option A",
    );
  }
  return { letter: found.letter, line: found.line.map(([lon, lat]) => [lon, lat] as LngLat) };
}

const fc = (features: Feature[]): Feature[] => features.map((f) => ({ ...f, geometry: roundGeometry(f.geometry) }));
const point = (p: LngLat, properties: Record<string, unknown>): Feature => ({ type: "Feature", properties, geometry: { type: "Point", coordinates: roundPt(p) } });
const lineOf = (l: LngLat[], properties: Record<string, unknown>): Feature => ({ type: "Feature", properties, geometry: { type: "LineString", coordinates: l.map(roundPt) } });

// Ground level along the line, from the samples: each sample's chainage on it, then
// straight lines between. Refused where the line strays from where it was sampled.
function groundAlong(line: LngLat[], ground: CorridorGround): (chainageM: number) => number {
  const placed = ground.samples
    .map(([lon, lat, level]) => ({ at: projectOnLine([lon, lat], line), level }))
    .filter((s) => s.at.distanceM <= 30)
    .sort((a, b) => a.at.chainageM - b.at.chainageM);
  const length = chainages(line).at(-1) ?? 0;
  const xs = placed.map((s) => s.at.chainageM);
  const gaps = [0, ...xs, length].slice(1).map((x, i, all) => x - (i ? (all[i - 1] as number) : 0));
  if (placed.length < 10 || Math.max(...gaps) > 120) {
    throw new GisError("outside_coverage", `${GROUND} has ground levels along alignment option A only (Don Mills Road). This line strays from it, so its depths can't be worked out`);
  }
  const ys = placed.map((s) => s.level);
  return (x: number) => {
    if (x <= (xs[0] as number)) return ys[0] as number;
    for (let i = 1; i < xs.length; i++) {
      if (x <= (xs[i] as number)) {
        const t = (x - (xs[i - 1] as number)) / ((xs[i] as number) - (xs[i - 1] as number) || 1);
        return (ys[i - 1] as number) + t * ((ys[i] as number) - (ys[i - 1] as number));
      }
    }
    return ys.at(-1) as number;
  };
}

// A railway's name as people say it: "Bala Subdivision (GO Transit)".
const railName = (r: { name?: string; operator?: string }) => {
  const name = r.name?.replace(/^.*? - /, "");
  return name ? `${name}${r.operator ? ` (${r.operator})` : ""}` : `a railway${r.operator ? ` (${r.operator})` : ""}`;
};

// Where highways, rivers and railways cross the line: one per name, the first.
export function findCrossings(line: LngLat[], osm: CorridorOsm): (Crossing & { at: LngLat })[] {
  const ch = chainages(line);
  const out: (Crossing & { at: LngLat })[] = [];
  const shapes: { name: string; kind: Crossing["kind"]; line: LngLat[] }[] = [
    ...osm.roads.filter((r) => r.highway === "motorway").map((r) => ({ name: r.ref ? `Highway ${r.ref}` : (r.name ?? "a highway"), kind: "highway" as const, line: r.line })),
    ...osm.water.filter((w) => w.kind === "river" && w.line).map((w) => ({ name: w.name ?? "a river", kind: "river" as const, line: w.line as LngLat[] })),
    ...osm.rail.map((r) => ({ name: railName(r), kind: "rail" as const, line: r.line })),
  ];
  for (const s of shapes) {
    for (let i = 0; i < line.length - 1; i++) {
      for (let j = 0; j < s.line.length - 1; j++) {
        const t = segmentHit(line[i] as LngLat, line[i + 1] as LngLat, s.line[j] as LngLat, s.line[j + 1] as LngLat);
        if (t === null) continue;
        const c = (ch[i] as number) + t * ((ch[i + 1] as number) - (ch[i] as number));
        const known = out.find((o) => o.name === s.name);
        if (known) known.chainageM = Math.min(known.chainageM, c);
        else out.push({ name: s.name, kind: s.kind, chainageM: c, at: [0, 0] });
      }
    }
  }
  for (const o of out) o.at = roundPt(pointAt(line, o.chainageM).point);
  return out.sort((a, b) => a.chainageM - b.chainageM);
}

// The shortest way by arterial roads and ramps from a site to a highway, ignoring
// one-way rules and turn bans: a sketch of a haul route, not a permitted one.
export function truckRoute(site: LngLat, osm: CorridorOsm): { line: LngLat[]; roads: string[]; highway: string; lengthM: number } | null {
  const roads = osm.roads.filter((r) => TRUCK_ROADS.test(r.highway));
  const key = (p: LngLat) => `${p[0]},${p[1]}`;
  const nodes = new Map<string, LngLat>();
  const edges = new Map<string, { to: string; m: number; road: number }[]>();
  const goal = new Map<string, string>();
  roads.forEach((r, index) => {
    for (let i = 0; i < r.line.length; i++) {
      const p = r.line[i] as LngLat;
      nodes.set(key(p), p);
      if (r.highway === "motorway") goal.set(key(p), r.ref ? `Highway ${r.ref}` : (r.name ?? "a highway"));
      if (i === 0) continue;
      const q = r.line[i - 1] as LngLat;
      const m = distM(p, q);
      for (const [a, b] of [
        [key(p), key(q)],
        [key(q), key(p)],
      ] as const) {
        const list = edges.get(a) ?? [];
        list.push({ to: b, m, road: index });
        edges.set(a, list);
      }
    }
  });
  // Start from the arterial nearest the site.
  let start: string | undefined;
  let best = Infinity;
  for (const [k, p] of nodes) {
    if (goal.has(k)) continue;
    const d = distM(site, p);
    if (d < best) {
      best = d;
      start = k;
    }
  }
  if (!start || best > 1500) return null;
  const dist = new Map<string, number>([[start, 0]]);
  const prev = new Map<string, { from: string; road: number }>();
  const done = new Set<string>();
  // A plain priority list: a few thousand nodes.
  const open = [start];
  let reached: string | undefined;
  while (open.length) {
    open.sort((a, b) => (dist.get(a) as number) - (dist.get(b) as number) || a.localeCompare(b));
    const here = open.shift() as string;
    if (done.has(here)) continue;
    done.add(here);
    if (goal.has(here)) {
      reached = here;
      break;
    }
    for (const e of edges.get(here) ?? []) {
      const d = (dist.get(here) as number) + e.m;
      if (d < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, d);
        prev.set(e.to, { from: here, road: e.road });
        open.push(e.to);
      }
    }
  }
  if (!reached) return null;
  const path: LngLat[] = [];
  const names: string[] = [];
  for (let k: string | undefined = reached; k; k = prev.get(k)?.from) {
    path.unshift(nodes.get(k) as LngLat);
    const step = prev.get(k);
    if (step) {
      const road = roads[step.road];
      const name = road && !road.highway.endsWith("_link") && road.highway !== "motorway" ? road.name : undefined;
      if (name && names[0] !== name) names.unshift(name);
    }
  }
  return { line: [roundPt(site), ...path], roads: names, highway: goal.get(reached) as string, lengthM: Math.round((dist.get(reached) as number) + best) };
}

const km = (m: number) => `${(m / 1000).toFixed(1)} km`;
const n0 = (x: number) => Math.round(x).toLocaleString("en-CA");

const cache = new Map<string, Scenario>();
// For tests: work the next scenario out afresh.
export const forgetScenarios = () => cache.clear();

export function buildScenario(gis: Gis, option: Option): Scenario {
  const key = JSON.stringify(option);
  const known = cache.get(key);
  if (known) return known;
  const osm = gis.read<CorridorOsm>(OSM_FILE);
  const trca = gis.read<CorridorTrca>(TRCA_FILE);
  const ground = gis.read<CorridorGround>(GROUND_FILE);
  const parks = gis.read<FeatureCollection<Polygon | MultiPolygon>>(gis.dataset("toronto-parks-corridor").file);
  const heritage = gis.read<FeatureCollection<Point>>(gis.dataset("toronto-heritage-corridor").file);
  const line = simplify(option.line, 0.5);
  const level = groundAlong(line, ground);
  const total = chainages(line).at(-1) ?? 0;

  // 1. Scout. Launch sites near the start of the tunnel, reception near its end, laydown between.
  const s0 = SECTION.startM;
  const s1 = total - SECTION.endBeforeM;
  const windows: Record<Role, [number, number]> = { launch: [s0 - 400, s0 + 700], reception: [s1 - 700, total], laydown: [s0 + 700, s1 - 700] };
  const greenSpaces = parks.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).map((rings) => ({ name: String(f.properties?.name ?? ""), rings })));
  const heritagePoints = heritage.features.map((f) => f.geometry.coordinates as LngLat);
  const all = scoutSites({ line, windows, osm, greenSpaces, heritage: heritagePoints, regulated: trca.areas });
  const best = (role: Role) => all.find((s) => s.role === role);
  const launch = best("launch");
  const reception = best("reception");
  if (!launch || !reception) throw new GisError("no_sites", "The scout found no candidate land for a launch portal or a reception shaft along this line");

  // 2. The boxes sit on the line beside the top-ranked sites, at most 400 m in from the ends.
  const launchCh = Math.max(s0, Math.min(s0 + 400, projectOnLine(launch.location, line).chainageM));
  const receptionCh = Math.min(s1, Math.max(s1 - 400, projectOnLine(reception.location, line).chainageM));
  const section = sliceLine(line, launchCh, receptionCh);
  const crossingsAll = findCrossings(line, osm).filter((c) => c.chainageM > launchCh && c.chainageM < receptionCh);
  const crossings: Crossing[] = crossingsAll.map((c) => ({ name: c.name, kind: c.kind, chainageM: c.chainageM - launchCh }));

  // 3. Lay out the bores.
  const layout = layoutTunnel(section, crossings, (x) => level(launchCh + x));
  const [launchBox, receptionBox] = layout.shafts as [Layout["shafts"][number], Layout["shafts"][number]];
  const boredM = layout.boredM.to - layout.boredM.from;
  const spoil = { ...spoilPlan(boredM, RULES.diameterM), assumptions: SPOIL };

  // 4. Truck routes from each top site to a highway.
  const routes = [
    { from: "Launch site", site: launch },
    { from: "Reception site", site: reception },
  ].flatMap(({ from, site }) => {
    const route = truckRoute(site.location, osm);
    return route ? [{ from, ...route }] : [];
  });
  const launchRoute = routes.find((r) => r.from === "Launch site");

  // 5. Steps.
  const steps = buildSteps({
    launchName: sitePhrase(launch.name),
    receptionName: sitePhrase(reception.name),
    launch: launchBox.point,
    reception: receptionBox.point,
    middle: roundPt(pointAt(section, layout.lengthM / 2).point),
    firstCrossing: crossingsAll[0]?.at ?? launchBox.point,
    bearing: pointAt(section, layout.lengthM / 2).bearing,
    boredLengthM: boredM,
    diameterM: RULES.diameterM,
    launchDepthM: launchBox.depthM,
    receptionDepthM: receptionBox.depthM,
    boreholes: layout.boreholes.length,
    crossPassages: layout.crossPassages.length,
    coverM: { min: layout.cover.minM, max: layout.cover.maxM },
    depthM: layout.bores[0]?.depthM ?? { min: 0, max: 0 },
    crossings: crossingsAll.map((c) => c.name),
    truckRoads: launchRoute?.roads ?? [],
    truckHighway: launchRoute?.highway ?? "the nearest highway",
  });

  // 6. Layers.
  const shown = all.filter((s) => s.rank <= SHOWN[s.role]);
  const siteFeatures = shown.map((s) => ({
    type: "Feature" as const,
    properties: {
      id: s.id,
      name: `${ROLE_WORDS[s.role]} ${s.rank}: ${s.name}`,
      role: s.role,
      rank: s.rank,
      score: s.score,
      areaM2: s.areaM2,
      color: scoreColor(s.score),
      top: s.rank === 1 && s.role !== "laydown",
    },
    geometry: { type: "Polygon" as const, coordinates: s.rings },
  }));
  const boxes = layout.shafts.map((s) =>
    ({
      type: "Feature",
      properties: { id: s.id, name: s.id === "launch" ? "Launch portal (open cut)" : "Reception shaft", depthM: s.depthM, lengthM: s.lengthM, widthM: s.widthM },
      geometry: { type: "Polygon", coordinates: [rectangle(s.point, s.bearing, s.lengthM, s.widthM)] },
    }) as Feature,
  );
  // Places to keep away from, near the boxes and the top sites: named only if public.
  const anchors = [launchBox.point, receptionBox.point, launch.location, reception.location];
  const near = (p: LngLat, m: number) => anchors.some((a) => distM(a, p) <= m);
  const receptorFeatures: Feature[] = [
    ...osm.receptors
      .filter((r) => r.kind !== "homes" && near(r.point, 350))
      .map((r) => point(r.point, { kind: r.kind, ...(r.name ? { name: r.name } : {}) })),
    ...heritagePoints.filter((h) => near(h, 350)).map((h) => point(h, { kind: "heritage property" })),
    // The nearest homes to each box.
    ...[launchBox, receptionBox].flatMap((box) => {
      const home = osm.homes.reduce<LngLat | undefined>((b, h) => (!b || distM(box.point, h) < distM(box.point, b) ? h : b), undefined);
      return home ? [point(home, { kind: "homes", nearest: box.id === "launch" ? "Nearest homes to the launch portal" : "Nearest homes to the reception shaft", distanceM: Math.round(distM(box.point, home)) })] : [];
    }),
  ];

  const osmCite = gis.cite(OSM);
  const groundCite = gis.cite(GROUND);
  const scenarioWarning = `${LABEL}. Computed from open data by stated rules and assumptions, for engineers and planners to check: nobody has proposed this tunnel.`;
  const t = (value: number, unit: string, label: string): Total => ({ value, unit, label });
  const depths = layout.bores[0]?.depthM ?? { min: 0, max: 0 };
  const layers: Scenario["layers"] = {
    sites: {
      kind: "polygons",
      features: fc(siteFeatures),
      dataset: osmCite,
      title: TITLES.sites,
      color: COLORS.sites,
      totals: {
        candidates: t(all.length, "sites", "Illustrative scenario: candidate work sites the scout found"),
        launchCandidates: t(all.filter((s) => s.role === "launch").length, "sites", "Illustrative scenario: candidate launch sites"),
        receptionCandidates: t(all.filter((s) => s.role === "reception").length, "sites", "Illustrative scenario: candidate reception sites"),
        topLaunchScore: t(launch.score, "points of 100", "Illustrative scenario: the top launch candidate's score"),
      },
      warnings: [
        scenarioWarning,
        "Ranked by a stated rule, never chosen: engineers and staff would evaluate the sites, and people decide.",
        "Sites are named by land use and the nearest public streets, never by a business or owner. Ownership was not checked, and no owner has been contacted.",
        "Land in parks and the City's green spaces is ruled out, though the Ontario Line itself proposed staging in part of Moss Park (ontario-line-eiar-2022 p. 151): a rule a planner could change.",
      ],
    },
    bores: {
      kind: "lines",
      features: fc(layout.bores.map((b) => lineOf(simplify(b.line, 1), { id: b.id, name: b.label, diameterM: RULES.diameterM }))),
      dataset: groundCite,
      title: TITLES.bores,
      color: COLORS.bores,
      totals: {
        boredLength: t(boredM, "m", "Illustrative scenario: each bore's length between the boxes"),
        maxDepth: t(depths.max, "m", "Illustrative scenario: deepest tunnel bottom below the ground"),
        minCover: t(layout.cover.minM, "m", "Illustrative scenario: least ground above the tunnel"),
        maxCover: t(layout.cover.maxM, "m", "Illustrative scenario: most ground above the tunnel"),
        diameter: t(RULES.diameterM, "m", "Illustrative scenario: each bore's diameter (assumption)"),
      },
      warnings: [
        scenarioWarning,
        `Depth comes from a stated rule on a national elevation model: at least 2 diameters of ground over the tunnel, 2.5 under a highway or railway, 2 below a riverbed taken as ${RULES.riverbedBelowSurfaceM} m under the water, and no grade steeper than 4%. Boreholes would set the real depth.`,
      ],
    },
    shafts: {
      kind: "polygons",
      features: fc(boxes),
      dataset: groundCite,
      title: TITLES.shafts,
      color: COLORS.shafts,
      totals: {
        launchDepth: t(launchBox.depthM, "m", "Illustrative scenario: launch portal's depth"),
        receptionDepth: t(receptionBox.depthM, "m", "Illustrative scenario: reception shaft's depth"),
      },
      warnings: [scenarioWarning, `Box sizes are assumptions: launch ${RULES.launchShaft.lengthM} by ${RULES.launchShaft.widthM} m, reception ${RULES.receptionShaft.lengthM} by ${RULES.receptionShaft.widthM} m. The ramp down from the elevated tail track isn't designed.`],
    },
    boreholes: {
      kind: "points",
      features: fc(layout.boreholes.map((b) => point(b.location, { id: b.id, chainageM: b.chainageM, depthM: b.depthM, purpose: b.purpose }))),
      dataset: groundCite,
      title: TITLES.boreholes,
      color: COLORS.boreholes,
      totals: {
        boreholes: t(layout.boreholes.length, "boreholes", "Illustrative scenario: geotechnical boreholes"),
        deepest: t(Math.max(...layout.boreholes.map((b) => b.depthM)), "m", "Illustrative scenario: deepest borehole"),
      },
      warnings: [scenarioWarning, "Every 75 m is a planning assumption: FHWA's guide gives 15 to 30 m in adverse soft ground and 90 to 150 m in favourable ground. A geotechnical engineer sets the real spacing."],
    },
    "cross-passages": {
      kind: "lines",
      features: fc(layout.crossPassages.map((c) => lineOf(c.line, { id: c.id, chainageM: c.chainageM }))),
      dataset: groundCite,
      title: TITLES["cross-passages"],
      color: COLORS["cross-passages"],
      totals: { crossPassages: t(layout.crossPassages.length, "cross-passages", "Illustrative scenario: cross-passages between the bores, at most 244 m apart (NFPA 130)") },
      warnings: [scenarioWarning],
    },
    trucks: {
      kind: "lines",
      features: fc(routes.map((r) => lineOf(simplify(r.line, 2), { name: `${r.from} to ${highway(r.highway)}`, via: r.roads.join(", "), lengthM: r.lengthM }))),
      dataset: osmCite,
      title: TITLES.trucks,
      color: COLORS.trucks,
      totals: {
        truckloads: t(spoil.truckloads, "truckloads", "Illustrative scenario: truckloads of spoil from both bores"),
        trucksPerDay: t(spoil.trucksPerDay, "trucks a day", "Illustrative scenario: dump trucks a day while both machines bore"),
      },
      warnings: [
        scenarioWarning,
        "The shortest way by arterial roads and ramps, ignoring one-way rules, turn bans and truck restrictions: a sketch, not a permitted haul route.",
        `Spoil: bulking ${SPOIL.bulking}, ${SPOIL.truckM3} m³ a truck, ${SPOIL.advanceMPerDay} m a day for each of ${SPOIL.machines} machines, trucks leaving over ${SPOIL.haulHours} hours a day: all assumptions.`,
      ],
    },
    receptors: {
      kind: "points",
      features: fc(receptorFeatures),
      dataset: osmCite,
      title: TITLES.receptors,
      color: COLORS.receptors,
      totals: { receptors: t(receptorFeatures.length, "places", "Illustrative scenario: homes, schools and other places near the work") },
      warnings: [scenarioWarning, "From OpenStreetMap and the City's Heritage Register: homes and schools OpenStreetMap doesn't map are missing. Only public places, such as parks, are named."],
    },
  };
  const record: Scenario["record"] = {
    sites: ["candidates"],
    bores: ["boredLength", "maxDepth"],
    shafts: [],
    boreholes: ["boreholes"],
    "cross-passages": ["crossPassages"],
    trucks: ["truckloads", "trucksPerDay"],
    receptors: [],
  };

  const crossingWords = listOf(crossingsAll.map((c) => the(c.name)));
  const scenario: Scenario = {
    label: LABEL,
    title: `What if the Don Mills extension went underground? A ${km(layout.lengthM)} twin-bore tunnel from north of Science Centre to Sheppard`,
    basis:
      `The Ontario Line's Preliminary Design Business Case says "Tail track may be provided for reversing and storing trains north of Science Centre station, aligned to protect for a possible northward future extension" (${PDBC} p. 60). ` +
      `This scenario asks what it would take to bore the study's alignment option A, along Don Mills Road, from a portal north of Science Centre to a reception shaft just south of Don Mills station on Line 4${crossingWords ? `, passing under ${crossingWords}` : ""}. ` +
      "Nobody has proposed this tunnel, and the agents do not choose a site: engineers and staff evaluate, and people decide.",
    option: option.letter,
    method: "tbm-twin-bore",
    alignmentSource:
      `The study's alignment option A, traced along the TTC's 25 Don Mills route shape. Land, homes, schools, roads, water and rail from OpenStreetMap (as of ${osm.osmBase}, © OpenStreetMap contributors, ODbL 1.0). ` +
      `Green spaces and the Heritage Register from City of Toronto Open Data (Open Government Licence – Toronto). TRCA's Regulated Area (updated ${trca.updated}, TRCA Open Data Licence v1.0). Ground levels from Natural Resources Canada's CDEM (Open Government Licence – Canada).`,
    lengthM: layout.lengthM,
    section: { fromM: Math.round(launchCh), toM: Math.round(receptionCh), line: simplify(section, 1).map(roundPt) },
    weights: WEIGHT_LABELS.map((w) => ({ label: w.label, weight: WEIGHTS[w.key] })),
    sites: shown.map(({ rings: _rings, ...s }) => s),
    proposed: { launch: launch.id, reception: reception.id },
    candidates: { launch: all.filter((s) => s.role === "launch").length, reception: all.filter((s) => s.role === "reception").length, laydown: all.filter((s) => s.role === "laydown").length },
    crossings: crossingsAll.map((c) => ({ ...c, chainageM: Math.round(c.chainageM - launchCh) })),
    layout: { ...layout, bores: layout.bores.map(({ line: _line, ...b }) => ({ ...b, diameterM: RULES.diameterM })) },
    spoil,
    trucks: routes.map(({ from, roads, highway, lengthM }) => ({ from, roads, highway, lengthM })),
    steps,
    limits: limits(trca),
    references: REFERENCES,
    layers,
    record,
  };
  cache.set(key, scenario);
  return scenario;
}

function limits(trca: CorridorTrca): string[] {
  return [
    "An illustrative scenario only: Metrolinx and the City have not proposed a tunnel for the extension, and the study's own figures don't assume one.",
    "No geotechnical data: soil, rock and groundwater are unknown until boreholes are drilled. Glacial soils and groundwater in the East Don valley could change the method, the depth or whether a tunnel is practical at all.",
    "No utilities data: buried pipes, cables and the Highway 401 structures' foundations are not mapped here.",
    "No property data: the scout doesn't know who owns each site or whether it could be leased. Sites come from OpenStreetMap tags, which can be out of date.",
    `TRCA's mapped Regulated Area (updated ${trca.updated}) is a conceptual line, not a precise one, and an unmapped feature can still be regulated: TRCA confirms.`,
    "Distances are straight lines, except the truck routes, which take the shortest way by arterial roads and ignore one-way rules and truck bans.",
    `Ground levels are from a national elevation model (about 20 m cells, rounded to the metre). The riverbed is assumed ${RULES.riverbedBelowSurfaceM} m below the water it shows.`,
    `Bore diameter (${RULES.diameterM} m), the 4% grade, the 600 m before the portal, box sizes, durations, advance rate (${SPOIL.advanceMPerDay} m a day for each machine), bulking (${SPOIL.bulking}) and truck size (${SPOIL.truckM3} m³) are assumptions, not a design or a schedule. Cost is not estimated.`,
    "Stations: the study's illustrative stations at Lawrence and York Mills, and the link to Line 4 at Don Mills, are not designed here. In a real drive the machines would pass through station boxes built ahead of them.",
    "The ramp from the elevated tail track down to the portal isn't designed: how the line leaves the guideway north of Science Centre is for Metrolinx's engineers.",
    "Approvals: the Ontario Line was assessed under O. Reg. 341/20, its own regulation under the Environmental Assessment Act. Which assessment an extension would need is to confirm with Metrolinx and the Ministry of the Environment, Conservation and Parks.",
    "Renders are illustrations made by an image model. They show the kind of work, not a design.",
  ];
}

export const REFERENCES = [
  `Metrolinx, Ontario Line Preliminary Design Business Case (2020), p. 60: the tail track north of Science Centre station "aligned to protect for a possible northward future extension" (${PDBC}).`,
  `Metrolinx, Ontario Line Environmental Impact Assessment Report (2022), pp. 152, 156, 157: the Gerrard portal and TBM launch site, the Minton Place portal where the machines come out, and the Science Centre Station laydown and staging areas; pp. 71, 73: hoarding, conveyors and truck routing; p. 485: Metrolinx exempt from the City's noise by-laws (${EIAR}).`,
  `City of Toronto Municipal Code, Chapter 591, Noise, § 591-2.3 (construction hours), § 591-3.1 (government work), § 591-3.2 (exemption permits) (${NOISE_BYLAW}).`,
  "NFPA 130, Standard for Fixed Guideway Transit and Passenger Rail Systems (National Fire Protection Association): cross-passages between twin bores no more than 244 m (800 ft) apart.",
  'FHWA-NHI-10-034, Technical Manual for Design and Construction of Road Tunnels: Civil Elements (US Federal Highway Administration, 2009), s. 3.5.2.1, p. 3-16: "In general, borings should be extended to at least 1.5 tunnel diameters below the proposed tunnel invert" and "Borings at shafts should extend at least 1.5 times the depth of the shaft". The 75 m spacing is a planning assumption between its Table 3-4 ranges.',
  "Ontario Regulation 41/24 (Conservation Authorities Act): permits for development in TRCA's regulated areas.",
  "OpenStreetMap contributors, via the Overpass API. Open Database Licence (ODbL) 1.0.",
  "Toronto and Region Conservation Authority, TRCA Regulated Area. TRCA Open Data Licence v1.0.",
  "Natural Resources Canada, Canadian Digital Elevation Model, altitude service. Open Government Licence – Canada.",
  "City of Toronto Open Data: Green Spaces and the Heritage Register. Open Government Licence – Toronto.",
  "Ported from municipal-agents' construction scout lens, which built the same kind of scenario for Waterloo Region's ION Stage 2.",
];

// Compact plain text for an agent: always says first that it is a scenario, never a plan.
export function summaryText(s: Scenario): string {
  const out: string[] = [];
  out.push(`${s.label.toUpperCase()}.`);
  out.push(`Scenario: ${s.title}.`);
  out.push(`Basis: ${s.basis}`);
  out.push("Method: two parallel tunnels (twin bores) dug by tunnel boring machines (TBMs), launched from an open-cut portal.");
  const b = s.layout.bores[0];
  if (b) {
    out.push(
      `Layout: 2 bores, each ${n0(b.lengthM)} m long and ${b.diameterM} m across, ${RULES.boreOffsetM * 2} m apart centre to centre; top of tunnel ${s.layout.cover.minM}-${s.layout.cover.maxM} m below ground, bottom ${b.depthM.min}-${b.depthM.max} m. ` +
        "Depth rule: at least 2 diameters of ground over the tunnel, 2.5 under a highway or railway, 2 below a riverbed; grades no steeper than 4% (assumption).",
    );
  }
  for (const box of s.layout.shafts) out.push(`${box.id === "launch" ? "Launch portal" : "Reception shaft"}: about ${box.lengthM} by ${box.widthM} m, about ${box.depthM} m deep, ${n0(s.section.fromM + box.chainageM)} m along the line from Don Valley station.`);
  if (s.crossings.length) out.push(`Crossings: ${s.crossings.map((c) => `${c.name} at ${n0(c.chainageM)} m into the tunnel`).join("; ")}.`);
  out.push(
    `Cross-passages: ${s.layout.crossPassages.length}, no more than 244 m apart (NFPA 130). Boreholes: ${s.layout.boreholes.length} (every 75 m, 3 at each box, 2 each side of each crossing), at least 1.5 diameters below the tunnel bottom and 1.5 times a box's depth at the boxes (FHWA-NHI-10-034, s. 3.5.2.1), so ${Math.min(...s.layout.boreholes.map((h) => h.depthM))}-${Math.max(...s.layout.boreholes.map((h) => h.depthM))} m deep.`,
  );
  const sp = s.spoil;
  out.push(
    `Spoil (estimate): ${n0(sp.inSituM3)} m3 in the ground, ${n0(sp.looseM3)} m3 loose (bulking ${sp.assumptions.bulking}), about ${n0(sp.truckloads)} truckloads at ${sp.assumptions.truckM3} m3 each; about ${sp.trucksPerDay} trucks a day (${sp.trucksPerHour} an hour over ${sp.assumptions.haulHours} hours) while both machines bore at ${sp.assumptions.advanceMPerDay} m a day each; about ${sp.boringMonths} months of boring.`,
  );
  for (const r of s.trucks) out.push(`Truck route sketch: ${r.from} ${r.roads.length ? `along ${listOf(r.roads)} ` : ""}to ${highway(r.highway)}, about ${km(r.lengthM)}.`);
  out.push(`Scoring rule (weights out of 100): ${s.weights.map((w) => `${w.label}: ${w.weight}`).join("; ")}. Area sizes are municipal-agents' stated assumption (${AREA_NEED.launch[1] / 10000} ha for a launch site); the EIAR gives none.`);
  out.push(`Candidate sites (ranked within each role: the scout ranks them and picks none; engineers evaluate and people decide). Found: ${s.candidates.launch} launch, ${s.candidates.reception} reception, ${s.candidates.laydown} laydown:`);
  for (const site of s.sites) {
    const rec = site.nearestSensitive;
    out.push(
      `- ${ROLE_WORDS[site.role]} ${site.rank}: ${site.name}, score ${site.score}/100, ${(site.areaM2 / 10000).toFixed(1)} ha open, ${n0(site.distanceToLineM)} m from the line, ${site.landUse}` +
        `${rec ? `, nearest ${rec.kind}${rec.name ? ` (${rec.name})` : ""} ${n0(rec.distanceM)} m` : ""}${site.truckAccess ? `, ${n0(site.truckAccess.distanceM)} m to ${site.truckAccess.road}` : ""}` +
        `${site.regulatedShare > 0.02 ? `, ${Math.round(site.regulatedShare * 100)}% in TRCA's Regulated Area` : ""}. Good: ${site.reasons.join(" ")} Check: ${site.concerns.join(" ")}`,
    );
  }
  out.push("Steps (durations are assumptions):");
  for (const step of s.steps) out.push(`${step.n}. ${step.title} (${step.duration}). ${step.plain} What residents would notice: ${step.whatResidentsNotice}${step.precedent ? ` Precedent: ${step.precedent}` : ""}`);
  out.push(`Noise: ${NOISE.rule}: ${NOISE.source} ${NOISE.exemption}`);
  out.push(`Limits: ${s.limits.join(" ")}`);
  out.push(`References: ${s.references.join(" | ")}`);
  return out.join("\n");
}

export const isPart = (value: string): value is Part => (PARTS as readonly string[]).includes(value);

