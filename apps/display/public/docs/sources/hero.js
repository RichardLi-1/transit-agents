// The picture at the top of /docs/sources/blog/, for the eye only. On the left, a city's
// street grid with two transit lines crossing, and a proposed extension drawing itself
// north, as a study would propose it. On the right, a plan's pages stacking up, the top
// one with its lines of text and a quote marked. Paper grain over both. About four
// seconds, once, when first seen.
import { BOUNCE, SPRING, at, canvas, el, mount } from "../draw.js";

const W = 960;
const H = 540;
const HALF = W / 2;

// Streets: the grid, a few main roads heavier, and one road on the diagonal.
const AVENUES = [40, 105, 175, 250, 330, 400, 455];
const STREETS = [55, 130, 205, 280, 350, 425, 495];
const MAIN = new Set([175, 280, 400]);
// Two lines: one along a main street, one up from the south and along the diagonal to
// the interchange, and the proposed extension north of it.
const LINE_A = "M-12 280 L492 280";
const LINE_B = "M400 552 L400 430 L250 280";
const INTERCHANGE = [250, 280];
const EXTENSION = [[250, 262], [250, 236], [250, 210], [250, 184], [250, 158], [250, 132], [250, 106], [250, 80]];
const END = [250, 66];
const STATIONS_A = [[70, 280], [175, 280], [330, 280], [430, 280]];
const STATIONS_B = [[400, 490], [325, 355]];

// A point on a flat plane at height z, seen from the isometric corner (x, y).
function iso(x, y, u, v, z) {
  const c = Math.cos(Math.PI / 6);
  const s = Math.sin(Math.PI / 6);
  return [x + (u - v) * c, y + (u + v) * s - z];
}

const poly = (points) => `M${points.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L")} Z`;

// A sheet of paper, thin, with its top face, front-left and front-right edges.
function sheet(parent, x, y, w, d, z, t) {
  const p = (u, v, h) => iso(x, y, u, v, z + h);
  el("path", { d: poly([p(0, d, 0), p(w, d, 0), p(w, d, t), p(0, d, t)]), class: "hero-left" }, parent);
  el("path", { d: poly([p(w, 0, 0), p(w, d, 0), p(w, d, t), p(w, 0, t)]), class: "hero-right" }, parent);
  el("path", { d: poly([p(0, 0, t), p(w, 0, t), p(w, d, t), p(0, d, t)]), class: "hero-top" }, parent);
}

function layout() {
  return { w: W, h: H };
}

function draw(L) {
  const { svg, nodes, movers, show, play, pop } = canvas(L);
  svg.classList.add("hero-art");
  const defs = el("defs", {}, svg);
  const clip = el("clipPath", { id: "hero-map" }, defs);
  el("rect", { x: 0, y: 0, width: HALF, height: H }, clip);
  const grain = el("filter", { id: "hero-grain", x: 0, y: 0, width: 1, height: 1 }, defs);
  el("feTurbulence", { type: "fractalNoise", baseFrequency: 0.85, numOctaves: 2, stitchTiles: "stitch" }, grain);
  el("feColorMatrix", { type: "saturate", values: 0 }, grain);

  // The map: streets first, then the lines on them.
  const map = el("g", { "clip-path": "url(#hero-map)" }, nodes);
  el("rect", { x: 0, y: 0, width: HALF, height: H, class: "hero-tint" }, map);
  const streets = el("g", {}, map);
  for (const x of AVENUES) el("line", { x1: x, y1: 0, x2: x, y2: H, class: MAIN.has(x) ? "hero-road" : "hero-street" }, streets);
  for (const y of STREETS) el("line", { x1: 0, y1: y, x2: HALF, y2: y, class: MAIN.has(y) ? "hero-road" : "hero-street" }, streets);
  el("line", { x1: 120, y1: H, x2: HALF, y2: 150, class: "hero-street" }, streets);
  play(streets, [{ opacity: 0 }, { opacity: 1 }], 0, 600);

  const draws = (d, delay, duration) => {
    const line = el("path", { d, class: "hero-line", pathLength: 1 }, map);
    play(line, [{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], delay, duration);
  };
  draws(LINE_A, 300, 900);
  draws(LINE_B, 700, 800);
  const stop = ([cx, cy], delay, r = 7) => pop(el("circle", { cx, cy, r, class: "hero-stop pop" }, map), "scale(.2)", delay, 600);
  STATIONS_A.forEach((p, i) => stop(p, 900 + i * 110));
  STATIONS_B.forEach((p, i) => stop(p, 1300 + i * 110));
  stop(INTERCHANGE, 1500, 11);

  // The proposed extension, a dash at a time, and its end station, pulsing.
  EXTENSION.forEach(([x, y], i) => {
    const dash = el("line", { x1: x, y1: y, x2: x, y2: y - 12, class: "hero-proposed" }, map);
    play(dash, [{ opacity: 0 }, { opacity: 1 }], 1800 + i * 90, 160);
  });
  const end = el("circle", { cx: END[0], cy: END[1], r: 10, class: "hero-new pop" }, map);
  pop(end, "scale(.2)", 2600, 700, BOUNCE);
  const ring = el("circle", { cx: END[0], cy: END[1], r: 10, class: "hero-ring pop gone" }, map);
  play(ring, [{ opacity: 0.9, transform: "scale(1)" }, { opacity: 0, transform: "scale(3)" }], 2800, 1000);

  // A train along the first line.
  const train = el("rect", { x: -14, y: -6, width: 28, height: 12, rx: 6, class: "hero-train move gone" }, movers);
  play(train, [{ opacity: 0, transform: at([-20, 280]) }, { opacity: 1, transform: at([40, 280]), offset: 0.1 }, { opacity: 1, transform: at([440, 280]), offset: 0.9 }, { opacity: 0, transform: at([500, 280]) }], 1200, 2600, "linear");

  // The plan: its pages stacking up, the top one written on, a quote marked.
  el("rect", { x: HALF, y: 0, width: HALF, height: H, class: "hero-dark" }, nodes);
  const stack = el("g", {}, nodes);
  const corner = { x: 748, y: 132 };
  const page = { w: 200, d: 260 };
  const sheets = 5;
  for (let i = 0; i < sheets; i++) {
    const g = el("g", { class: "pop" }, stack);
    sheet(g, corner.x + (i % 2 ? 4 : -3), corner.y, page.w, page.d, i * 9, 4);
    pop(g, "translate(0px, -70px)", 400 + i * 170, 800, SPRING);
  }
  const top = (sheets - 1) * 9 + 4;
  const face = (u0, v0, u1, v1) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => iso(corner.x - 3, corner.y, u, v, top)));
  // The quote, marked under its line.
  const QUOTE = 5;
  const mark = el("path", { d: face(14, 28 + QUOTE * 22 - 6, 186, 28 + QUOTE * 22 + 10), class: "hero-mark" }, stack);
  play(mark, [{ opacity: 0 }, { opacity: 1 }], 2500, 500);
  [0.8, 0.62, 0.74, 0.4, 0.7, 0.84, 0.66, 0.78, 0.5].forEach((share, i) => {
    const v = 28 + i * 22;
    const bar = el("path", { d: face(22, v, 22 + 156 * share, v + 4), class: i === QUOTE ? "hero-quote" : "hero-text" }, stack);
    play(bar, [{ opacity: 0 }, { opacity: 1 }], 1500 + i * 70, 300);
  });

  // Paper grain over both halves.
  el("rect", { x: 0, y: 0, width: W, height: H, filter: "url(#hero-grain)", class: "hero-grain" }, svg);
  return { svg, show };
}

mount(document.getElementById("hero"), draw, layout, layout);
