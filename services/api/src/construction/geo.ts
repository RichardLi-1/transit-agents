// Geometry for the construction scout, in WGS84 [lon, lat]. Distances in metres.
// Over a few kilometres a local flat projection (equirectangular about a reference
// latitude) is accurate to well under 0.1%, which is plenty for scouting sites.
// Ported from municipal-agents' construction lens (lenses/construction/geo.ts).
import type { Geometry } from "geojson";

export type LngLat = [number, number];

const R = 6371008.8; // mean Earth radius, m
const RAD = Math.PI / 180;

// Great-circle distance (haversine), metres.
export function distM(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

// A local metric frame about a reference point: x east, y north, metres.
export interface Frame {
  toXY(p: LngLat): [number, number];
  toLngLat(xy: [number, number]): LngLat;
}

export function frameAt(ref: LngLat): Frame {
  const kx = R * RAD * Math.cos(ref[1] * RAD);
  const ky = R * RAD;
  return {
    toXY: (p) => [(p[0] - ref[0]) * kx, (p[1] - ref[1]) * ky],
    toLngLat: ([x, y]) => [ref[0] + x / kx, ref[1] + y / ky],
  };
}

const pt = (p: number[] | undefined): LngLat => [p?.[0] ?? 0, p?.[1] ?? 0];

// Area of a ring, square metres.
export function ringAreaM2(ring: number[][]): number {
  if (ring.length < 3) return 0;
  const f = frameAt(pt(ring[0]));
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = f.toXY(pt(ring[i]));
    const [xj, yj] = f.toXY(pt(ring[j]));
    s += xj * yi - xi * yj;
  }
  return Math.abs(s) / 2;
}

// A polygon's area: its outer ring less its holes.
export function polygonAreaM2(rings: number[][][]): number {
  if (!rings.length) return 0;
  return Math.max(0, ringAreaM2(rings[0] ?? []) - rings.slice(1).reduce((a, r) => a + ringAreaM2(r), 0));
}

// Area-weighted centroid of a ring.
export function ringCentroid(ring: number[][]): LngLat {
  const f = frameAt(pt(ring[0]));
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = f.toXY(pt(ring[i]));
    const [xj, yj] = f.toXY(pt(ring[j]));
    const k = xj * yi - xi * yj;
    a += k;
    cx += (xi + xj) * k;
    cy += (yi + yj) * k;
  }
  if (Math.abs(a) < 1e-9) return pt(ring[0]);
  return f.toLngLat([cx / (3 * a), cy / (3 * a)]);
}

export function pointInRing(p: LngLat, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = pt(ring[i]);
    const [xj, yj] = pt(ring[j]);
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInPolygon(p: LngLat, rings: number[][][]): boolean {
  if (!rings.length || !pointInRing(p, rings[0] ?? [])) return false;
  for (let k = 1; k < rings.length; k++) if (pointInRing(p, rings[k] ?? [])) return false;
  return true;
}

// Cumulative chainage (metres) at each vertex of a line.
export function chainages(line: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push((out[i - 1] ?? 0) + distM(line[i - 1] as LngLat, line[i] as LngLat));
  return out;
}

export function lineLengthM(line: LngLat[]): number {
  return chainages(line).at(-1) ?? 0;
}

// The nearest point on a line to p: its chainage, the distance and the point.
export function projectOnLine(p: LngLat, line: LngLat[]): { chainageM: number; distanceM: number; point: LngLat } {
  const f = frameAt(p);
  const ch = chainages(line);
  let best = { chainageM: 0, distanceM: Infinity, point: line[0] as LngLat };
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = f.toXY(line[i] as LngLat);
    const [bx, by] = f.toXY(line[i + 1] as LngLat);
    const dx = bx - ax;
    const dy = by - ay;
    const L2 = dx * dx + dy * dy;
    const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2));
    const x = ax + t * dx;
    const y = ay + t * dy;
    const d = Math.hypot(x, y);
    const c0 = ch[i] ?? 0;
    const c1 = ch[i + 1] ?? c0;
    if (d < best.distanceM) best = { chainageM: c0 + t * (c1 - c0), distanceM: d, point: f.toLngLat([x, y]) };
  }
  return best;
}

// Distance from p to a polygon: 0 inside, else to its outer ring.
export function distToPolygon(p: LngLat, rings: number[][][]): number {
  if (pointInPolygon(p, rings)) return 0;
  return projectOnLine(p, (rings[0] ?? []).map(pt)).distanceM;
}

// Point at a chainage along the line, with the direction of travel (degrees from north).
export function pointAt(line: LngLat[], chainageM: number): { point: LngLat; bearing: number } {
  const ch = chainages(line);
  const c = Math.max(0, Math.min(ch.at(-1) ?? 0, chainageM));
  let i = 0;
  while (i < line.length - 2 && (ch[i + 1] ?? 0) < c) i++;
  const seg = (ch[i + 1] ?? 0) - (ch[i] ?? 0);
  const t = seg === 0 ? 0 : (c - (ch[i] ?? 0)) / seg;
  const f = frameAt(line[i] as LngLat);
  const [bx, by] = f.toXY((line[i + 1] ?? line[i]) as LngLat);
  return { point: f.toLngLat([bx * t, by * t]), bearing: (Math.atan2(bx, by) / RAD + 360) % 360 };
}

// The part of a line between two chainages.
export function sliceLine(line: LngLat[], fromM: number, toM: number): LngLat[] {
  const ch = chainages(line);
  const out: LngLat[] = [pointAt(line, fromM).point];
  for (let i = 0; i < line.length; i++) if ((ch[i] ?? 0) > fromM && (ch[i] ?? 0) < toM) out.push(line[i] as LngLat);
  out.push(pointAt(line, toM).point);
  return out;
}

// A line shifted sideways: positive offset to the right of the direction of travel.
export function offsetLine(line: LngLat[], offsetM: number): LngLat[] {
  const f = frameAt(line[0] as LngLat);
  const xy = line.map((p) => f.toXY(p));
  const normal = (i: number): [number, number] => {
    const a = xy[Math.max(0, i - 1)] as [number, number];
    const b = xy[Math.min(xy.length - 1, i + 1)] as [number, number];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    return [dy / L, -dx / L]; // right-hand normal
  };
  return xy.map((p, i) => {
    const [nx, ny] = normal(i);
    return f.toLngLat([p[0] + nx * offsetM, p[1] + ny * offsetM]);
  });
}

// A rectangle (closed ring) centred on a point, long side along a bearing.
export function rectangle(center: LngLat, bearingDeg: number, lengthM: number, widthM: number): LngLat[] {
  const f = frameAt(center);
  const b = bearingDeg * RAD;
  const ux = Math.sin(b);
  const uy = Math.cos(b); // along
  const vx = uy;
  const vy = -ux; // across
  const corners: [number, number][] = [
    [-lengthM / 2, -widthM / 2],
    [lengthM / 2, -widthM / 2],
    [lengthM / 2, widthM / 2],
    [-lengthM / 2, widthM / 2],
  ];
  const ring = corners.map(([a, c]) => f.toLngLat([a * ux + c * vx, a * uy + c * vy]));
  return [...ring, ring[0] as LngLat];
}

// Douglas-Peucker simplification with a tolerance in metres.
export function simplify(line: LngLat[], tolM: number): LngLat[] {
  if (line.length < 3) return line.slice();
  const f = frameAt(line[0] as LngLat);
  const xy = line.map((p) => f.toXY(p));
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, ay] = xy[a] as [number, number];
    const [bx, by] = xy[b] as [number, number];
    const dx = bx - ax;
    const dy = by - ay;
    const L = Math.hypot(dx, dy) || 1;
    let best = -1;
    let bi = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = xy[i] as [number, number];
      const d = Math.abs(dy * x - dx * y + bx * ay - by * ax) / L;
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    if (best > tolM) {
      keep[bi] = 1;
      stack.push([a, bi], [bi, b]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

// A closed ring simplified: split at the vertex farthest from its first, so each half
// has two distinct ends, as Douglas-Peucker needs. A ring too small to keep three
// corners is kept as it was.
export function simplifyRing(ring: LngLat[], tolM: number): LngLat[] {
  if (ring.length < 5) return ring.slice();
  const first = ring[0] as LngLat;
  let far = 1;
  for (let i = 1; i < ring.length - 1; i++) if (distM(first, ring[i] as LngLat) > distM(first, ring[far] as LngLat)) far = i;
  const a = simplify(ring.slice(0, far + 1), tolM);
  const b = simplify(ring.slice(far), tolM);
  const out = [...a, ...b.slice(1)];
  return out.length >= 4 ? out : ring.slice();
}

// Where segment p1→p2 crosses p3→p4, as a share of the way along p1→p2, or null.
export function segmentHit(p1: LngLat, p2: LngLat, p3: LngLat, p4: LngLat): number | null {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const [x3, y3] = p3;
  const [x4, y4] = p4;
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (den === 0) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

export function round5(x: number): number {
  return Math.round(x * 1e5) / 1e5;
}

export function roundPt(p: LngLat | number[]): LngLat {
  return [round5(p[0] ?? 0), round5(p[1] ?? 0)];
}

// Every coordinate in a geometry rounded to 5 decimals (about 1 m).
export function roundGeometry<G extends Geometry>(g: G): G {
  const r = (c: unknown): unknown => (Array.isArray(c) && typeof c[0] === "number" ? roundPt(c as number[]) : Array.isArray(c) ? c.map(r) : c);
  if (g.type === "GeometryCollection") return { ...g, geometries: g.geometries.map(roundGeometry) };
  return { ...g, coordinates: r((g as { coordinates: unknown }).coordinates) } as G;
}

// Linear ramp: 0 at `zero`, 1 at `one` (either order), clamped.
export function ramp(x: number, zero: number, one: number): number {
  if (zero === one) return x >= one ? 1 : 0;
  return Math.max(0, Math.min(1, (x - zero) / (one - zero)));
}
