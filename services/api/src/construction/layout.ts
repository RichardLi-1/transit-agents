// Lay out a twin-bore tunnel along a section: the bores, their depth from a stated
// cover rule, cross-passages, geotechnical boreholes and the long-section. Every rule
// is stated in RULES with where it comes from; the maths is pure and tested.
// Ported from municipal-agents' construction lens (lenses/construction/layout.ts).
import { chainages, type LngLat, offsetLine, pointAt, roundPt, sliceLine } from "./geo.ts";

export const RULES = {
  // Outside diameter of each boring machine, and so of each bore, metres. An assumption:
  // municipal-agents' scout took it from Metrolinx's Eglinton Crosstown machines; the
  // Ontario Line's own size isn't in the sources here.
  diameterM: 6.5,
  // Each bore's centre sits this far either side of the line: 15 m centre to centre.
  boreOffsetM: 7.5,
  // Cover over the top of the tunnel (its crown): 2 diameters along the route.
  coverDiameters: 2,
  // Under a highway or a railway: 2.5 diameters (assumption).
  crossingCoverDiameters: 2.5,
  // Under a river: 2 diameters below its bed, taken as 3 m below the water the elevation model shows.
  riverCoverDiameters: 2,
  riverbedBelowSurfaceM: 3,
  // How far either side of a crossing its cover rule applies, metres.
  crossingInfluenceM: 40,
  // Steepest grade the bores may take (assumption for a light metro in tunnel).
  maxGrade: 0.04,
  // NFPA 130: cross-passages no more than 244 m (800 ft) apart.
  crossPassageMaxM: 244,
  // Geotechnical boreholes along the line, metres apart (a planning assumption).
  boreholeSpacingM: 75,
  // Boreholes go at least this many diameters below the invert (FHWA-NHI-10-034, s. 3.5.2.1, p. 3-16).
  boreholeBelowInvertDiameters: 1.5,
  // Boreholes at shafts go at least this many times the shaft's depth (same section).
  shaftBoreholeDepthFactor: 1.5,
  // Boxes (assumed): the launch portal long enough to assemble a machine and its first gantries.
  launchShaft: { lengthM: 45, widthM: 24 },
  receptionShaft: { lengthM: 22, widthM: 24 },
  // A shaft's floor below the invert (base slab and sump), metres.
  shaftBelowInvertM: 2,
} as const;

export type Rules = typeof RULES;

export type Crossing = {
  name: string; // "Highway 401", "Don River East Branch"
  kind: "highway" | "river" | "rail";
  chainageM: number; // along the section
};

// Required crown elevation at a chainage: ground minus the cover the rule asks for.
export function requiredCrown(ch: number, ground: number, crossings: Crossing[], r: Rules = RULES): number {
  let cover = r.coverDiameters * r.diameterM;
  let top = ground;
  for (const c of crossings) {
    if (Math.abs(c.chainageM - ch) > r.crossingInfluenceM) continue;
    if (c.kind === "highway" || c.kind === "rail") cover = Math.max(cover, r.crossingCoverDiameters * r.diameterM);
    if (c.kind === "river") {
      top = Math.min(top, ground - r.riverbedBelowSurfaceM);
      cover = Math.max(cover, r.riverCoverDiameters * r.diameterM);
    }
  }
  return top - cover;
}

// The shallowest crown profile at or below every required crown and never steeper
// than maxGrade: f(x) = min over j of (req_j + g·|x − x_j|).
export function gradeLimitedCrown(xs: number[], req: number[], maxGrade: number): number[] {
  return xs.map((x) => {
    let best = Infinity;
    for (let j = 0; j < xs.length; j++) best = Math.min(best, (req[j] as number) + maxGrade * Math.abs(x - (xs[j] as number)));
    return best;
  });
}

// Cross-passages: evenly spaced, never more than the limit apart (the shafts count as exits).
export function crossPassageChainages(lengthM: number, maxM: number = RULES.crossPassageMaxM): number[] {
  const n = Math.max(0, Math.ceil(lengthM / maxM) - 1);
  const step = lengthM / (n + 1);
  return Array.from({ length: n }, (_, i) => Math.round(step * (i + 1)));
}

// Borehole chainages every `spacing` along the line, from the start to the end.
export function boreholeChainages(lengthM: number, spacing: number = RULES.boreholeSpacingM): number[] {
  const n = Math.max(1, Math.round(lengthM / spacing));
  const step = lengthM / n;
  return Array.from({ length: n + 1 }, (_, i) => Math.round(step * i));
}

// Borehole depth: down to the invert, then 1.5 diameters more, rounded up to the metre.
export function boreholeDepth(groundM: number, invertM: number, r: Rules = RULES): number {
  return Math.ceil(groundM - invertM + r.boreholeBelowInvertDiameters * r.diameterM);
}

// At a shaft: the deeper of the invert rule and 1.5 times the shaft's depth.
export function shaftBoreholeDepth(groundM: number, invertM: number, shaftDepthM: number, r: Rules = RULES): number {
  return Math.max(boreholeDepth(groundM, invertM, r), Math.ceil(r.shaftBoreholeDepthFactor * shaftDepthM));
}

// y at x, from samples sorted by x.
export function interp(xs: number[], ys: number[], x: number): number {
  if (x <= (xs[0] as number)) return ys[0] as number;
  for (let i = 1; i < xs.length; i++) {
    if (x <= (xs[i] as number)) {
      const t = (x - (xs[i - 1] as number)) / ((xs[i] as number) - (xs[i - 1] as number) || 1);
      return (ys[i - 1] as number) + t * ((ys[i] as number) - (ys[i - 1] as number));
    }
  }
  return ys.at(-1) as number;
}

export type Layout = {
  lengthM: number;
  bores: { id: string; label: string; line: LngLat[]; lengthM: number; depthM: { min: number; max: number } }[];
  crossPassages: { id: string; location: LngLat; chainageM: number; line: LngLat[] }[];
  boreholes: { id: string; location: LngLat; chainageM: number; depthM: number; purpose: string }[];
  profile: { chainageM: number; groundM: number; crownM: number; invertM: number; feature?: string }[];
  // The bored stretch, between the boxes' inner walls.
  boredM: { from: number; to: number };
  shafts: { id: "launch" | "reception"; chainageM: number; point: LngLat; bearing: number; depthM: number; lengthM: number; widthM: number }[];
  cover: { minM: number; maxM: number };
};

// `ground(x)` gives the ground level at a chainage along the section.
export function layoutTunnel(section: LngLat[], crossings: Crossing[], ground: (chainageM: number) => number, sampleM = 25, r: Rules = RULES): Layout {
  const L = chainages(section).at(-1) ?? 0;
  const set = new Set<number>();
  for (let x = 0; x < L; x += sampleM) set.add(Math.round(x));
  set.add(Math.round(L));
  for (const c of crossings) set.add(Math.round(c.chainageM));
  const xs = [...set].sort((a, b) => a - b);
  const levels = xs.map(ground);
  const req = xs.map((x, i) => requiredCrown(x, levels[i] as number, crossings, r));
  const crown = gradeLimitedCrown(xs, req, r.maxGrade);
  const invert = crown.map((c) => c - r.diameterM);
  const covers = xs.map((_, i) => (levels[i] as number) - (crown[i] as number));
  const depths = xs.map((_, i) => (levels[i] as number) - (invert[i] as number));

  // The launch box spans the first of the section; the machines start at its far wall
  // and stop at the reception box's near wall. The bored length leaves both out.
  const a = r.launchShaft.lengthM;
  const b = L - r.receptionShaft.lengthM;
  const bored = sliceLine(section, a, b);
  const left = offsetLine(bored, -r.boreOffsetM);
  const right = offsetLine(bored, r.boreOffsetM);
  const depth = { min: +Math.min(...depths).toFixed(1), max: +Math.max(...depths).toFixed(1) };
  const boredLength = Math.round(b - a);
  const bores = [
    { id: "bore-west", label: "Southbound bore (west of the line)", line: left.map(roundPt), lengthM: boredLength, depthM: depth },
    { id: "bore-east", label: "Northbound bore (east of the line)", line: right.map(roundPt), lengthM: boredLength, depthM: depth },
  ];
  const crossPassages = crossPassageChainages(b - a, r.crossPassageMaxM).map((c, i) => ({
    id: `cp-${i + 1}`,
    location: roundPt(pointAt(section, a + c).point),
    chainageM: Math.round(a + c),
    line: [roundPt(pointAt(left, c).point), roundPt(pointAt(right, c).point)],
  }));

  const at = (x: number) => ({ g: interp(xs, levels, x), inv: interp(xs, invert, x) });
  const boreholes: Layout["boreholes"] = [];
  const add = (x: number, purpose: string, sideM = 0, shaftDepthM = 0) => {
    const xc = Math.max(0, Math.min(L, x));
    const p = sideM ? pointAt(offsetLine(section, sideM), xc).point : pointAt(section, xc).point;
    const { g, inv } = at(xc);
    const depthM = shaftDepthM ? shaftBoreholeDepth(g, inv, shaftDepthM, r) : boreholeDepth(g, inv, r);
    boreholes.push({ id: "", location: roundPt(p), chainageM: Math.round(xc), depthM, purpose });
  };
  for (const x of boreholeChainages(b - a, r.boreholeSpacingM)) add(a + x, `Along the line, between the two bores, every ${r.boreholeSpacingM} m`);

  const shaftDepth = (x: number) => Math.ceil(interp(xs, levels, x) - interp(xs, invert, x) + r.shaftBelowInvertM);
  const c0 = pointAt(section, a / 2);
  const c1 = pointAt(section, (b + L) / 2);
  const shafts: Layout["shafts"] = [
    { id: "launch", chainageM: Math.round(a / 2), point: roundPt(c0.point), bearing: c0.bearing, depthM: shaftDepth(a / 2), ...r.launchShaft },
    { id: "reception", chainageM: Math.round((b + L) / 2), point: roundPt(c1.point), bearing: c1.bearing, depthM: shaftDepth((b + L) / 2), ...r.receptionShaft },
  ];
  // Three holes at each box: two opposite corners and the middle.
  for (const s of shafts) {
    const name = s.id === "launch" ? "Launch portal" : "Reception shaft";
    const half = s.lengthM / 2 - 3;
    add(s.chainageM - half, `${name}, corner (1.5 times the box's depth)`, -(s.widthM / 2 - 2), s.depthM);
    add(s.chainageM, `${name}, centre (1.5 times the box's depth)`, 0, s.depthM);
    add(s.chainageM + half, `${name}, corner (1.5 times the box's depth)`, s.widthM / 2 - 2, s.depthM);
  }
  for (const c of crossings) {
    add(c.chainageM - 30, `${c.name}, south side`, -r.boreOffsetM * 2);
    add(c.chainageM + 30, `${c.name}, north side`, r.boreOffsetM * 2);
  }
  boreholes.sort((p, q) => p.chainageM - q.chainageM || p.purpose.localeCompare(q.purpose));
  boreholes.forEach((h, i) => {
    h.id = `bh-${i + 1}`;
  });

  const profile: Layout["profile"] = xs.map((x, i) => ({
    chainageM: x,
    groundM: +(levels[i] as number).toFixed(1),
    crownM: +(crown[i] as number).toFixed(1),
    invertM: +(invert[i] as number).toFixed(1),
  }));
  const nearest = (x: number) => profile.reduce((best, q) => (Math.abs(q.chainageM - x) < Math.abs(best.chainageM - x) ? q : best), profile[0] as Layout["profile"][number]);
  nearest(shafts[0]?.chainageM ?? 0).feature = "Launch portal";
  nearest(shafts[1]?.chainageM ?? L).feature = "Reception shaft";
  for (const c of crossings) {
    const p = profile.find((q) => q.chainageM === Math.round(c.chainageM));
    if (p) p.feature = c.name;
  }

  return {
    lengthM: Math.round(L),
    bores,
    crossPassages,
    boreholes,
    profile,
    boredM: { from: a, to: Math.round(b) },
    shafts,
    cover: { minM: +Math.min(...covers).toFixed(1), maxM: +Math.max(...covers).toFixed(1) },
  };
}
