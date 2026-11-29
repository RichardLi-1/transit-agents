// The citation diagram on /docs/sources/: a page of a plan, kept as text; the words
// behind a figure light up on it; the figure goes to the service's check and is
// accepted, with its page. A second figure, whose words aren't on the page, is refused.
// About six seconds, once, when it first comes into view. Its words are for the eye
// only: the figure's description says it all to a screen reader.
import { SPRING, at, bezier, box, canvas, el, mount, smooth, words } from "../draw.js";

// The real figure: page 118 of the TTC's 2026 Annual Network Plan says "a weekly
// system ridership increase of 1,680 customers". The refused one is made up.
const GOOD = "1,680 customers · p. 118";
const BAD = "2,100 customers · p. 118";
// The page's lines of text, as fractions of its width; the sixth holds the quote.
const LINES = [0.84, 0.74, 0.8, 0.5, 0.78, 0.86, 0.7, 0.82, 0.6, 0.42];
const QUOTE = 5;

// Each layout: where everything sits, in the drawing's own units.
function wide() {
  return {
    w: 1200,
    h: 470,
    size: { label: 23, small: 19, chip: 18, value: 56, cite: 17 },
    page: { x: 40, y: 70, w: 250, h: 330 },
    gap: 26,
    bar: 10,
    title: [40, 444],
    chip: { w: 250, h: 40 },
    check: { cx: 600, cy: 245, r: 56 },
    inLine: [[318, 245], [544, 245]],
    route: (from, to) => [from, [from[0] + 120, from[1]], [to[0] - 120, to[1]], to],
    outLine: [[656, 245], [760, 245]],
    card: {
      box: { x: 760, y: 170, w: 400, h: 150 },
      label: [792, 216],
      value: [792, 282],
      cite: { x: 1036, y: 254, w: 92, h: 34 },
      badge: { cx: 1112, cy: 214, r: 20 },
    },
    refuse: { line: [[600, 301], [600, 330]], ring: { cx: 600, cy: 354, r: 22 }, label: [600, 410], anchor: "middle" },
  };
}

// For a post's column of words: the same, closer together.
function mid() {
  return {
    w: 760,
    h: 420,
    size: { label: 19, small: 15, chip: 15, value: 44, cite: 14 },
    page: { x: 24, y: 56, w: 200, h: 270 },
    gap: 21,
    bar: 8,
    title: [24, 360],
    chip: { w: 210, h: 34 },
    check: { cx: 400, cy: 190, r: 46 },
    inLine: [[256, 190], [354, 190]],
    route: (from, to) => [from, [from[0] + 90, from[1]], [to[0] - 90, to[1]], to],
    outLine: [[446, 190], [516, 190]],
    card: {
      box: { x: 516, y: 126, w: 228, h: 128 },
      label: [536, 164],
      value: [536, 224],
      cite: { x: 654, y: 200, w: 72, h: 28 },
      badge: { cx: 718, cy: 158, r: 16 },
    },
    refuse: { line: [[400, 236], [400, 262]], ring: { cx: 400, cy: 284, r: 18 }, label: [400, 330], anchor: "middle" },
  };
}

function tall() {
  return {
    w: 600,
    // Room below the card for the replay button.
    h: 990,
    tall: true,
    size: { label: 29, small: 24, chip: 24, value: 64, cite: 22 },
    page: { x: 134, y: 70, w: 300, h: 360 },
    gap: 30,
    bar: 12,
    title: [284, 478],
    anchor: "middle",
    chip: { w: 330, h: 50 },
    check: { cx: 150, cy: 600, r: 58 },
    inLine: [[284, 500], [284, 552], [150, 512], [150, 542]],
    route: (from, to) => [from, [from[0], from[1] + 160], [to[0], to[1] - 160], to],
    outLine: [[150, 658], [150, 724]],
    card: {
      box: { x: 18, y: 724, w: 564, h: 184 },
      label: [54, 778],
      value: [54, 858],
      cite: { x: 420, y: 822, w: 120, h: 44 },
      badge: { cx: 520, cy: 768, r: 26 },
    },
    refuse: { line: [[208, 600], [246, 600]], ring: { cx: 274, cy: 600, r: 26 }, label: [314, 609], anchor: "start" },
  };
}

// A figure leaving the page for the check: keyframes from `start` to `end` of the
// animation's time, as offsets, along the route, shrinking a little on the way.
function travel(route, start, end, steps = 16) {
  const frames = [];
  for (let j = 1; j <= steps; j++) {
    const t = smooth(j / steps);
    frames.push({ offset: start + ((end - start) * j) / steps, opacity: 1, transform: at(bezier(route, t), 1 - 0.2 * t) });
  }
  return frames;
}

function draw(L) {
  const { svg, nodes, movers, show, play, pop, stroke, line } = canvas(L);

  // The plan: a page kept as text, with more behind it.
  const { page } = L;
  [28, 14].forEach((shift, i) => {
    const sheet = box(nodes, { ...page, x: page.x + shift, y: page.y - shift }, { class: "node sheet pop" }, 18);
    pop(sheet, "translate(0px, 10px) scale(.96)", i * 90, 700, SPRING);
  });
  const sheet = el("g", { class: "pop" }, nodes);
  box(sheet, page, { class: "node" }, 18);
  pop(sheet, "translate(0px, 14px) scale(.9)", 180, 700, SPRING);
  const left = page.x + page.w * 0.12;
  const top = page.y + page.h * 0.12;
  const quote = { x: left - 8, y: top + QUOTE * L.gap - L.bar * 0.7, w: page.w * 0.76 + 16, h: L.bar * 2.4 };
  // The quote's words, marked, under its line of text.
  const mark = box(nodes, quote, { class: "mark grow" }, 6);
  play(mark, [{ transform: "scaleX(0)" }, { transform: "none" }], 1300, 520);
  LINES.forEach((share, i) => {
    const bar = box(nodes, { x: left, y: top + i * L.gap, w: page.w * 0.76 * share, h: L.bar }, { class: i === QUOTE ? "tick grow" : "bar grow" });
    play(bar, [{ transform: "scaleX(0)" }, { transform: "none" }], 480 + i * 55, 420);
  });
  words(nodes, L.title, L.size.small, "2026 Annual Network Plan", { class: "muted", ...(L.anchor ? { "text-anchor": L.anchor } : {}) });

  // The service's check.
  line(L.inLine, 1700, 460);
  const check = el("g", { class: "pop" }, nodes);
  el("circle", { cx: L.check.cx, cy: L.check.cy, r: L.check.r, class: "ink" }, check);
  words(check, [L.check.cx, L.check.cy + L.size.label * 0.36], L.size.label, "Check", { "text-anchor": "middle", class: "on" });
  pop(check, "scale(.4)", 1950, 700);
  const ring = el("circle", { cx: L.check.cx, cy: L.check.cy, r: L.check.r, class: "ring pop gone" }, nodes);
  play(ring, [{ opacity: 0.5, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.8)" }], 2150, 900);

  // A figure, with its page, drawn at the drawing's corner and moved into place.
  const chip = (text) => {
    const node = el("g", { class: "move gone" }, movers);
    const { w, h } = L.chip;
    box(node, { x: -w / 2, y: -h / 2, w, h }, { class: "node" });
    words(node, [0, L.size.chip * 0.36], L.size.chip, text, { "text-anchor": "middle", "font-weight": 500 });
    return node;
  };
  const from = [quote.x + quote.w / 2, quote.y + quote.h / 2];
  const to = [L.check.cx, L.check.cy];
  const route = L.route(from, to);
  const lift = [{ offset: 0, opacity: 0, transform: at(from, 0.6) }, { offset: 0.14, opacity: 1, transform: at(from) }];

  // The real one goes in, and comes out accepted.
  play(chip(GOOD), [...lift, ...travel(route, 0.14, 0.86), { offset: 1, opacity: 0, transform: at(to, 0.3) }], 2500, 1200, "linear");
  line(L.outLine, 3600, 340);
  const card = el("g", { class: "pop" }, nodes);
  box(card, L.card.box, { class: "node" }, L.tall ? 34 : 30);
  words(card, L.card.label, L.size.small, "Weekly riders gained", { class: "muted" });
  words(card, L.card.value, L.size.value, "1,680", { "font-weight": 500, "letter-spacing": "-0.03em" });
  const cite = L.card.cite;
  box(card, cite, { class: "chip" });
  words(card, [cite.x + cite.w / 2, cite.y + cite.h / 2 + L.size.cite * 0.36], L.size.cite, "p. 118", { "text-anchor": "middle", "font-weight": 500 });
  pop(card, "translate(-16px, 0px) scale(.9)", 3850, 700, SPRING);
  const { cx, cy, r } = L.card.badge;
  pop(el("circle", { cx, cy, r, class: "ink pop" }, nodes), "scale(.3)", 4100, 700);
  const tick = el("path", { d: `M${cx - 0.48 * r} ${cy + 0.02 * r} l${0.31 * r} ${0.31 * r} l${0.57 * r} ${-0.62 * r}`, class: "check", pathLength: 1 }, nodes);
  stroke(tick, 4300, 380);

  // The made-up one goes in, is shaken off, and falls away refused.
  const shake = [10, -10, 7, -5, 0].map((dx, j) => ({ offset: 0.62 + j * 0.05, opacity: 1, transform: at([to[0] + dx, to[1]], 0.8) }));
  const drop = L.refuse.ring;
  play(chip(BAD), [...lift, ...travel(route, 0.14, 0.62), ...shake, { offset: 1, opacity: 0, transform: at([drop.cx, drop.cy], 0.4) }], 4500, 1900, "linear");
  line(L.refuse.line, 5950, 240, "dots");
  pop(el("circle", { ...drop, class: "ring pop" }, nodes), "scale(.3)", 6050, 700);
  const k = 0.36 * drop.r;
  const cross = el("path", { d: `M${drop.cx - k} ${drop.cy - k} L${drop.cx + k} ${drop.cy + k} M${drop.cx + k} ${drop.cy - k} L${drop.cx - k} ${drop.cy + k}`, class: "cross", pathLength: 1 }, nodes);
  stroke(cross, 6200, 360);
  const refused = words(nodes, L.refuse.label, L.size.small, "Not on the page", { class: "muted", "text-anchor": L.refuse.anchor });
  play(refused, [{ opacity: 0 }, { opacity: 1 }], 6250, 400);

  return { svg, show };
}

mount(document.getElementById("check"), draw, wide, tall, mid);
