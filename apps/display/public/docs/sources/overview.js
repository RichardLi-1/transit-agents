// The diagram at the top of /docs/sources/blog/: plans, open data and the live feed go
// into the service; agents work through its tools, back and forth; a planner decides;
// and tests score the agents. About five seconds, once, when it first comes into view.
// Its words are for the eye only: the figure's description says it all to a screen reader.
import { SPRING, at, box, canvas, el, mount, words } from "../draw.js";

const INPUTS = [
  ["Plans", "10 reports, 852 pages"],
  ["Open data", "14 datasets"],
  ["Live feed", "TTC vehicles"],
];
const TOOLS = ["search_sources", "read_page", "route_stops", "record_figure"];

function wide() {
  return {
    w: 1200,
    h: 470,
    size: { label: 21, small: 17, tool: 16, agents: 21 },
    inputs: [90, 200, 310].map((cy) => ({ box: { x: 30, y: cy - 42, w: 310, h: 84 }, glyph: [52, cy - 20], label: [124, cy - 4], sub: [124, cy + 20], out: [340, cy] })),
    into: (out) => [out, [390, out[1]], [400, 200], [460, 200]],
    service: { box: { x: 460, y: 40, w: 290, h: 320 }, label: [605, 86], check: [605, 336] },
    tools: TOOLS.map((text, i) => ({ x: 484, y: 110 + i * 50, w: 242, h: 38, text })),
    talk: [[750, 200], [826, 200]],
    agents: { cx: 880, cy: 200, r: 54 },
    toPlanner: [[934, 200], [976, 200]],
    planner: { box: { x: 976, y: 158, w: 196, h: 84 }, badge: { cx: 1016, cy: 200, r: 20 }, label: [1048, 194], sub: [1048, 220] },
    toTests: [[880, 254], [880, 400]],
    tests: { box: { x: 460, y: 400, w: 712, h: 52 }, label: [490, 432], dots: { x: 960, cy: 426, gap: 26, r: 7 } },
  };
}

// For a post's column of words: the same, closer together.
function mid() {
  return {
    w: 760,
    h: 440,
    size: { label: 19, small: 15, tool: 14, agents: 19 },
    inputs: [62, 152, 242].map((cy) => ({ box: { x: 16, y: cy - 38, w: 232, h: 76 }, glyph: [30, cy - 20], label: [92, cy - 4], sub: [92, cy + 18], out: [248, cy] })),
    into: (out) => [out, [276, out[1]], [278, 152], [300, 152]],
    service: { box: { x: 300, y: 24, w: 200, h: 300 }, label: [400, 60], check: [400, 306] },
    tools: TOOLS.map((text, i) => ({ x: 316, y: 80 + i * 48, w: 168, h: 34, text })),
    talk: [[500, 152], [568, 152]],
    agents: { cx: 616, cy: 152, r: 48 },
    toPlanner: [[616, 200], [616, 236]],
    planner: { box: { x: 532, y: 236, w: 200, h: 72 }, badge: { cx: 566, cy: 272, r: 18 }, label: [594, 266], sub: [594, 290] },
    toTests: [[632, 308], [632, 352]],
    tests: { box: { x: 16, y: 352, w: 728, h: 50 }, label: [44, 383], dots: { x: 560, cy: 377, gap: 24, r: 6 } },
  };
}

function tall() {
  return {
    w: 600,
    h: 1080,
    tall: true,
    size: { label: 26, small: 21, tool: 20, agents: 26 },
    inputs: [64, 166, 268].map((cy) => ({ box: { x: 18, y: cy - 46, w: 564, h: 92 }, glyph: [44, cy - 25], label: [124, cy - 6], sub: [124, cy + 24], out: [300, cy + 46] })),
    // A spine down the cards' middle, seen between them, into the service.
    into: (out) => [out, [300, 350]],
    service: { box: { x: 18, y: 350, w: 564, h: 250 }, label: [300, 398], check: [300, 578] },
    tools: TOOLS.map((text, i) => ({ x: i % 2 ? 306 : 42, y: 424 + Math.floor(i / 2) * 60, w: 252, h: 46, text })),
    talk: [[300, 600], [300, 664]],
    agents: { cx: 300, cy: 722, r: 58 },
    toPlanner: [[300, 780], [300, 824]],
    planner: { box: { x: 150, y: 824, w: 300, h: 92 }, badge: { cx: 196, cy: 870, r: 24 }, label: [234, 864], sub: [234, 894] },
    toTests: [[242, 722], [60, 722], [44, 820], [44, 964]],
    tests: { box: { x: 18, y: 964, w: 564, h: 92 }, label: [48, 1000], dots: { x: 60, cy: 1032, gap: 30, r: 8 } },
  };
}

// Small marks for each input: a page of text, a route on a map, a vehicle sending its place.
function glyph(parent, kind, [x, y], s) {
  const g = el("g", { transform: `translate(${x} ${y}) scale(${s})` }, parent);
  if (kind === 0) {
    box(g, { x: 8, y: 0, w: 32, h: 40 }, { class: "node sheet" }, 5);
    for (const [dy, w] of [[8, 20], [15, 15], [22, 20], [29, 11]]) box(g, { x: 14, y: dy, w, h: 3 }, { class: "bar" }, 1.5);
  } else if (kind === 1) {
    box(g, { x: 0, y: 2, w: 48, h: 36 }, { class: "node sheet" }, 7);
    el("path", { d: "M8 31 C18 27 20 12 30 15 S40 9 42 9", class: "line" }, g);
    for (const [cx, cy] of [[8, 31], [30, 15], [42, 9]]) el("circle", { cx, cy, r: 3.2, class: "ink" }, g);
  } else {
    el("circle", { cx: 24, cy: 20, r: 5, class: "ink" }, g);
    for (const r of [11, 18]) {
      el("path", { d: `M${24 - r * 0.7} ${20 - r * 0.7} A${r} ${r} 0 0 0 ${24 - r * 0.7} ${20 + r * 0.7}`, class: "line" }, g);
      el("path", { d: `M${24 + r * 0.7} ${20 - r * 0.7} A${r} ${r} 0 0 1 ${24 + r * 0.7} ${20 + r * 0.7}`, class: "line" }, g);
    }
  }
}

function draw(L) {
  const { svg, nodes, movers, show, play, pop, stroke, line } = canvas(L);
  const scale = L.tall ? 1.25 : 1;

  // What goes in.
  L.inputs.forEach((input, i) => {
    const card = el("g", { class: "pop" }, nodes);
    box(card, input.box, { class: "node" }, 22);
    glyph(card, i, input.glyph, scale);
    words(card, input.label, L.size.label, INPUTS[i][0], { class: "strong" });
    words(card, input.sub, L.size.small, INPUTS[i][1], { class: "muted" });
    pop(card, "translate(-16px, 0px) scale(.94)", i * 120, 700, SPRING);
    line(L.into(input.out), 520 + i * 90, 460);
  });

  // The service and its tools.
  const service = el("g", { class: "pop" }, nodes);
  box(service, L.service.box, { class: "service" }, 30);
  words(service, L.service.label, L.size.label, "Service", { "text-anchor": "middle", class: "strong" });
  words(service, L.service.check, L.size.small, "Checks every figure", { "text-anchor": "middle", class: "muted" });
  pop(service, "scale(.94)", 900, 700, SPRING);
  const lit = L.tools.map((pill, i) => {
    const middle = [pill.x + pill.w / 2, pill.y + pill.h / 2 + L.size.tool * 0.36];
    const chip = el("g", { class: "pop" }, nodes);
    box(chip, pill, { class: "chip" });
    words(chip, middle, L.size.tool, pill.text, { "text-anchor": "middle" });
    pop(chip, "scale(.6)", 1150 + i * 90, 600);
    const on = el("g", { class: "gone" }, nodes);
    box(on, pill, { class: "chip-on" });
    words(on, middle, L.size.tool, pill.text, { "text-anchor": "middle", class: "on" });
    return on;
  });

  // The agents, working through the tools, back and forth.
  line(L.talk, 1700, 300, "dots");
  const agents = el("g", { class: "pop" }, nodes);
  el("circle", { cx: L.agents.cx, cy: L.agents.cy, r: L.agents.r, class: "ink" }, agents);
  words(agents, [L.agents.cx, L.agents.cy + L.size.agents * 0.36], L.size.agents, "Agents", { "text-anchor": "middle", class: "on" });
  pop(agents, "scale(.4)", 1800, 700);
  const ring = el("circle", { cx: L.agents.cx, cy: L.agents.cy, r: L.agents.r, class: "ring pop gone" }, nodes);
  play(ring, [{ opacity: 0.5, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.7)" }], 2000, 900);
  const [from, to] = L.talk;
  for (let k = 0; k < 4; k++) {
    const start = 2200 + k * 300;
    const tick = el("circle", { cx: 0, cy: 0, r: L.tall ? 8 : 7, class: "tick move gone" }, movers);
    play(
      tick,
      [
        { offset: 0, opacity: 0, transform: at(to) },
        { offset: 0.12, opacity: 1, transform: at(to) },
        { offset: 0.5, opacity: 1, transform: at(from, 0.7) },
        { offset: 0.88, opacity: 1, transform: at(to) },
        { offset: 1, opacity: 0, transform: at(to) },
      ],
      start,
      520,
      "linear",
    );
    play(lit[k], [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], start + 200, 420, "linear");
  }

  // A planner decides.
  line(L.toPlanner, 3500, 260);
  const planner = el("g", { class: "pop" }, nodes);
  box(planner, L.planner.box, { class: "node" }, 26);
  words(planner, L.planner.label, L.size.label, "Planner", { class: "strong" });
  words(planner, L.planner.sub, L.size.small, "decides", { class: "muted" });
  pop(planner, "translate(0px, 10px) scale(.9)", 3650, 700, SPRING);
  const { cx, cy, r } = L.planner.badge;
  pop(el("circle", { cx, cy, r, class: "ink pop" }, nodes), "scale(.3)", 3850, 700);
  const tick = el("path", { d: `M${cx - 0.48 * r} ${cy + 0.02 * r} l${0.31 * r} ${0.31 * r} l${0.57 * r} ${-0.62 * r}`, class: "check", pathLength: 1 }, nodes);
  stroke(tick, 4050, 360);

  // Tests score the agents.
  line(L.toTests, 4200, 420, "dots");
  const tests = el("g", { class: "pop" }, nodes);
  box(tests, L.tests.box, { class: "node" }, 26);
  words(tests, L.tests.label, L.size.label, "205 test cases score the agents", { class: "strong" });
  pop(tests, "translate(0px, 12px) scale(.96)", 4350, 700, SPRING);
  const d = L.tests.dots;
  for (let j = 0; j < 7; j++) {
    const dot = el("circle", { cx: d.x + j * d.gap, cy: d.cy, r: d.r, class: "ink pop" }, nodes);
    pop(dot, "scale(.2)", 4600 + j * 80, 500);
  }

  return { svg, show };
}

mount(document.getElementById("overview"), draw, wide, tall, mid);
