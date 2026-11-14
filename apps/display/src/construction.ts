// The construction scout's scenario as the display shows it: what GET
// /v1/studies/:id/construction gives, which layers belong to it, the camera for each
// step, and the long-section's drawing, worked out here so it can be tested without
// a page. Ported from municipal-agents' construction panel (web/src/construction).
import { FIELD_OF_VIEW, type Camera } from "./map/engine.ts";
import type { Layer } from "./map/layers.ts";
import { toPoint } from "./map/projection.ts";

export type Phase = "investigate" | "set-up" | "portal" | "launch" | "bore" | "breakthrough" | "restore";
export const PHASES: Phase[] = ["investigate", "set-up", "portal", "launch", "bore", "breakthrough", "restore"];

export type Focus = { center: [number, number]; distanceM: number; bearing: number; pitch: number; layers: string[] };

export type Step = {
  id: Phase;
  n: number;
  title: string;
  plain: string;
  duration: string;
  whatResidentsNotice: string;
  precedent?: string;
  mapFocus: Focus;
  render?: { url: string; prompt: string; model: string };
};

export type Site = {
  id: string;
  name: string;
  role: "launch" | "reception" | "laydown";
  rank: number;
  location: [number, number];
  areaM2: number;
  landUse: string;
  distanceToLineM: number;
  score: number;
  reasons: string[];
  concerns: string[];
  nearestSensitive?: { kind: string; name?: string; distanceM: number };
  truckAccess?: { road: string; distanceM: number };
};

export type ProfilePoint = { chainageM: number; groundM: number; crownM: number; invertM: number; feature?: string };

export type Scenario = {
  label: string;
  title: string;
  basis: string;
  option: string;
  lengthM: number;
  weights: { label: string; weight: number }[];
  sites: Site[];
  proposed: { launch: string; reception: string };
  candidates: Record<Site["role"], number>;
  crossings: { name: string; kind: "highway" | "river" | "rail"; chainageM: number }[];
  profile: ProfilePoint[];
  shafts: { id: "launch" | "reception"; chainageM: number; depthM: number; lengthM: number; widthM: number }[];
  boreholes: { id: string; chainageM: number; depthM: number }[];
  crossPassages: { id: string; chainageM: number }[];
  bores: { id: string; label: string; lengthM: number; diameterM: number; depthM: { min: number; max: number } }[];
  boredM: { from: number; to: number };
  cover: { minM: number; maxM: number };
  spoil: { truckloads: number; trucksPerDay: number; boringMonths: number; looseM3: number };
  trucks: { from: string; roads: string[]; highway: string; lengthM: number }[];
  steps: Step[];
  layers: Record<string, string>;
  limits: string[];
  references: string[];
};

// The scout's own layers, which its steps switch on and off.
export const isScenarioLayer = (layer: Pick<Layer, "operation">) => layer.operation?.name === "construction_scout";

// The camera a step asks for, in the map's metres and radians.
export function cameraOf(focus: Pick<Focus, "center" | "distanceM" | "bearing" | "pitch">): Camera {
  const [x, y] = toPoint(focus.center[1], focus.center[0]);
  return { x, y, distance: focus.distanceM, pitch: focus.pitch, bearing: (focus.bearing * Math.PI) / 180 };
}

// The camera moved sideways so its target shows `px` CSS pixels left of the canvas's
// middle, as when a panel covers the right of the map: metres a pixel spans at the
// target, along the screen's right as the camera faces.
export function shifted(camera: Camera, px: number, canvasHeight: number): Camera {
  if (!px || !canvasHeight) return camera;
  const metres = (px * 2 * camera.distance * Math.tan(FIELD_OF_VIEW / 2)) / canvasHeight;
  return { ...camera, x: camera.x + Math.cos(camera.bearing) * metres, y: camera.y - Math.sin(camera.bearing) * metres };
}

// The whole tunnel, every one of the scenario's layers on: the bore step's place,
// further out.
export function overview(s: Pick<Scenario, "steps" | "layers">): Focus | null {
  const bore = s.steps.find((step) => step.id === "bore") ?? s.steps[0];
  return bore ? { ...bore.mapFocus, distanceM: Math.max(bore.mapFocus.distanceM, 7600), pitch: 0.5, layers: Object.values(s.layers) } : null;
}

// A crossing's short name, for the long-section's labels.
export const shortName = (name: string) =>
  name
    .replace(/ \(.*\)$/, "")
    .replace(/^Highway /, "Hwy ")
    .replace(/^Don River East Branch$/, "East Don")
    .replace(/ Subdivision$/, " rail line");

export const ROLE: Record<Site["role"], string> = { launch: "Launch site", reception: "Reception site", laydown: "Laydown yard" };

// What the long-section shows at each step.
export function stage(phase: Phase) {
  return {
    bores: !["investigate", "set-up", "portal"].includes(phase),
    boxes: !["investigate", "set-up"].includes(phase),
    boring: phase === "bore",
    machine: phase === "launch" ? "start" : phase === "breakthrough" || phase === "restore" ? "end" : null,
    passages: phase === "breakthrough" || phase === "restore",
  } as const;
}

// The long-section's drawing, in a box W by H: ground, the bores' band and axis, the
// boxes, boreholes, crossings and cross-passages, with the vertical stretched.
export const W = 420;
export const H = 250;
const M = { l: 8, r: 8, t: 52, b: 28 };

export function interp(p: ProfilePoint[], c: number, k: "groundM" | "crownM" | "invertM"): number {
  const first = p[0] as ProfilePoint;
  if (c <= first.chainageM) return first[k];
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1] as ProfilePoint, p[i] as ProfilePoint];
    if (c <= b.chainageM) return a[k] + ((c - a.chainageM) / (b.chainageM - a.chainageM || 1)) * (b[k] - a[k]);
  }
  return (p.at(-1) as ProfilePoint)[k];
}

export function drawing(s: Pick<Scenario, "profile" | "shafts" | "boreholes" | "crossings" | "crossPassages" | "boredM">) {
  const p = s.profile;
  if (p.length < 2) return null;
  const maxX = (p.at(-1) as ProfilePoint).chainageM;
  const top = Math.max(...p.map((q) => q.groundM)) + 4;
  const holeBottom = Math.min(...s.boreholes.map((b) => interp(p, b.chainageM, "groundM") - b.depthM));
  const lowest = Math.min(holeBottom, ...p.map((q) => q.invertM)) - 3;
  const plotW = W - M.l - M.r;
  const plotH = H - M.t - M.b;
  const sx = plotW / maxX;
  const sy = plotH / (top - lowest);
  const x = (c: number) => M.l + c * sx;
  const y = (e: number) => M.t + (top - e) * sy;
  const bottom = H - M.b;
  const f = (n: number) => n.toFixed(1);
  const line = (key: "groundM" | "crownM") => p.map((q, i) => `${i ? "L" : "M"}${f(x(q.chainageM))} ${f(y(q[key]))}`).join(" ");
  const ground = line("groundM");
  const invertBack = [...p].reverse().map((q) => `L${f(x(q.chainageM))} ${f(y(q.invertM))}`).join(" ");
  const axisPts: [number, number][] = [];
  const { from, to } = s.boredM;
  const step = Math.max(10, (to - from) / 120);
  for (let c = from; c <= to + 0.1; c += step) {
    const cc = Math.min(c, to);
    axisPts.push([x(cc), y((interp(p, cc, "crownM") + interp(p, cc, "invertM")) / 2)]);
  }
  return {
    ground,
    groundArea: `${ground} L${f(x(maxX))} ${bottom} L${f(x(0))} ${bottom} Z`,
    band: `${line("crownM")} ${invertBack} Z`,
    axis: axisPts.map(([a, b], i) => `${i ? "L" : "M"}${f(a)} ${f(b)}`).join(" "),
    far: axisPts.map(([a, b], i) => `${i ? "L" : "M"}${f(a + 5)} ${f(b - 4)}`).join(" "),
    axisPts,
    boxes: s.shafts.map((b) => {
      const g = interp(p, b.chainageM, "groundM");
      return { id: b.id, depthM: b.depthM, x: x(b.chainageM), w: Math.max(10, b.lengthM * sx), y0: y(g), y1: y(g - b.depthM) };
    }),
    holes: s.boreholes.map((b) => {
      const g = interp(p, b.chainageM, "groundM");
      return { id: b.id, x: x(b.chainageM), y0: y(g), y1: y(g - b.depthM) };
    }),
    // Labels in two rows, so neighbours don't run into each other.
    crossings: s.crossings.map((c, i) => ({ ...c, label: shortName(c.name), row: i % 2, x: x(c.chainageM), gy: y(interp(p, c.chainageM, "groundM")) })),
    passages: s.crossPassages.map((c) => ({ id: c.id, x: x(c.chainageM), y: y((interp(p, c.chainageM, "crownM") + interp(p, c.chainageM, "invertM")) / 2) })),
    ticks: [...Array.from({ length: Math.floor((maxX - 250) / 1000) + 1 }, (_, i) => i * 1000), Math.round(maxX)].map((t) => ({ t, x: x(t) })),
    maxX,
    bottom,
    exaggeration: Math.max(1, Math.round(sy / sx)),
  };
}

// Where along its path, as a share of the way, a machine is drawn, and which way it faces.
export function along(pts: [number, number][], share: number): string {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - (pts[i] as [number, number])[0], p[1] - (pts[i] as [number, number])[1]));
  let d = share * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= (seg[i] as number) || i === seg.length - 1) {
      const t = seg[i] ? d / (seg[i] as number) : 0;
      const [x0, y0] = pts[i] as [number, number];
      const [x1, y1] = pts[i + 1] as [number, number];
      const a = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      return `translate(${(x0 + (x1 - x0) * t).toFixed(1)} ${(y0 + (y1 - y0) * t).toFixed(1)}) rotate(${a.toFixed(1)})`;
    }
    d -= seg[i] as number;
  }
  return "";
}

export const km = (m: number) => `${(m / 1000).toFixed(1)} km`;
export const ha = (m2: number) => `${(m2 / 10000).toFixed(1)} ha`;
export const metres = (m: number) => (m >= 1000 ? km(m) : `${Math.round(m / 10) * 10} m`);
