// The picture at the top of /docs/sources/trial/, for the eye only. On the left, a map:
// the old 124 fades away, and two lines, one from the west and one from the south, draw
// in to meet at the hospital, which pulses. On the right, a bus route on a dark ground,
// buses running along it, and a row of days filling in, one for each day checked.
// About four seconds, once, when first seen.
import { BOUNCE, SPRING, at, box, canvas, el, mount } from "../draw.js";

const W = 960;
const H = 540;
const HALF = W / 2;
const HOSPITAL = [300, 210];
const DAYS = 22;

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

  // The map: streets, the old route fading, the two new ones drawing in.
  const map = el("g", { "clip-path": "url(#hero-map)" }, nodes);
  el("rect", { x: 0, y: 0, width: HALF, height: H, class: "hero-tint" }, map);
  for (const x of [60, 150, 300, 400]) el("line", { x1: x, y1: 0, x2: x, y2: H, class: x === 300 ? "hero-road" : "hero-street" }, map);
  for (const y of [90, 210, 330, 450]) el("line", { x1: 0, y1: y, x2: HALF, y2: y, class: y === 330 ? "hero-road" : "hero-street" }, map);
  // The 124, which the new routes replace: there at first, then gone.
  const old = el("path", { d: "M300 330 L300 210", class: "hero-old gone" }, map);
  play(old, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 200, 1400);
  const draws = (d, delay) => {
    const line = el("path", { d, class: "hero-line", pathLength: 1 }, map);
    play(line, [{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], delay, 1000);
  };
  // The 52 from the west along the main street, then up to the hospital.
  draws("M-12 330 L268 330 Q300 330 300 298 L300 210", 900);
  // The 11 from the south up the avenue, then across to the hospital.
  draws("M400 552 L400 242 Q400 210 368 210 L300 210", 1100);
  for (const [cx, cy] of [[60, 330], [150, 330], [400, 450], [400, 330]]) pop(el("circle", { cx, cy, r: 8, class: "hero-stop pop" }, map), "scale(.2)", 1500, 600);
  const [hx, hy] = HOSPITAL;
  const hospital = el("g", { class: "pop" }, map);
  box(hospital, { x: hx - 22, y: hy - 22, w: 44, h: 44 }, { class: "hero-new-fill" }, 10);
  el("path", { d: `M${hx - 9} ${hy} H${hx + 9} M${hx} ${hy - 9} V${hy + 9}`, class: "hero-cross" }, hospital);
  pop(hospital, "scale(.3)", 2000, 700, BOUNCE);
  const ring = box(map, { x: hx - 22, y: hy - 22, w: 44, h: 44 }, { class: "hero-ring pop gone" }, 10);
  play(ring, [{ opacity: 0.9, transform: "scale(1)" }, { opacity: 0, transform: "scale(2.4)" }], 2300, 1000);

  // Every bus checked, every day.
  el("rect", { x: HALF, y: 0, width: HALF, height: H, class: "hero-dark" }, nodes);
  const route = "M520 380 L640 380 Q660 380 672 364 L736 280 Q748 264 768 264 L920 264";
  const line = el("path", { d: route, class: "hero-line on-dark", pathLength: 1 }, nodes);
  play(line, [{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], 300, 900);
  [[520, 380], [610, 380], [704, 322], [800, 264], [920, 264]].forEach(([cx, cy], i) =>
    pop(el("circle", { cx, cy, r: 9, class: "hero-stop pop" }, nodes), "scale(.2)", 800 + i * 100, 600),
  );
  const points = [[520, 380], [640, 380], [672, 364], [736, 280], [768, 264], [920, 264]];
  for (let k = 0; k < 2; k++) {
    const bus = el("rect", { x: -16, y: -7, width: 32, height: 14, rx: 7, class: "hero-train move gone" }, movers);
    const frames = points.map((p, j) => ({ offset: j / (points.length - 1), opacity: 1, transform: at(p) }));
    frames[0].opacity = 0;
    frames.at(-1).opacity = 0;
    play(bus, frames, 1200 + k * 1300, 2200, "linear");
  }
  const day = 16;
  const gap = 5;
  const perRow = 11;
  const left = HALF + (HALF - (perRow * (day + gap) - gap)) / 2;
  for (let i = 0; i < DAYS; i++) {
    const cell = box(nodes, { x: left + (i % perRow) * (day + gap), y: 120 + Math.floor(i / perRow) * (day + gap), w: day, h: day }, { class: "hero-day pop" }, 3);
    pop(cell, "scale(.2)", 1500 + i * 70, 500, SPRING);
  }

  el("rect", { x: 0, y: 0, width: W, height: H, filter: "url(#hero-grain)", class: "hero-grain" }, svg);
  return { svg, show };
}

mount(document.getElementById("hero"), draw, layout, layout);
