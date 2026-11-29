// What the docs' diagrams share (the ones in sources/): helpers to draw in SVG, a
// timeline of what appears when, and the player that plays a diagram once when it first
// comes into view, in the layout that suits the width it has. With reduced motion a
// diagram shows its last frame, still. flow.js came first, with its own copy of these.

const NS = "http://www.w3.org/2000/svg";

// Easing: a spring, overshooting and settling, where the browser can draw one.
const springs = CSS.supports("animation-timing-function", "linear(0, 1)");
function spring(damping) {
  if (!springs) return "cubic-bezier(.34, 1.56, .64, 1)";
  const w = 11;
  const wd = w * Math.sqrt(1 - damping * damping);
  const points = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    points.push(1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t)));
  }
  points[64] = 1;
  return `linear(${points.map((p) => +p.toFixed(4)).join(", ")})`;
}
export const BOUNCE = spring(0.42);
export const SPRING = spring(0.62);
export const EASE = "cubic-bezier(.2, .7, .2, 1)";
export const smooth = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function el(name, attributes, parent) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent?.append(node);
  return node;
}

export function words(parent, [x, y], size, text, attributes = {}) {
  const node = el("text", { x, y, "font-size": size, ...attributes }, parent);
  node.textContent = text;
  return node;
}

export function box(parent, { x, y, w, h }, attributes, round = h / 2) {
  return el("rect", { x, y, width: w, height: h, rx: round, ...attributes }, parent);
}

export const path = (p) => (p.length === 2 ? `M${p[0]} L${p[1]}` : `M${p[0]} C${p[1]} ${p[2]} ${p[3]}`);

export function bezier([a, b, c, d], t) {
  const u = 1 - t;
  return [0, 1].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
}

export const at = ([x, y], scale = 1) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;

// A drawing to fill, in three layers (lines under nodes under what moves), and its
// timeline: `show` lists [element, keyframes, timing]. Unmoved, the drawing is its
// last frame.
export function canvas(L) {
  const svg = el("svg", { viewBox: `0 0 ${L.w} ${L.h}`, class: `flow${L.tall ? " tall" : ""}`, "aria-hidden": "true", focusable: "false" });
  const lines = el("g", {}, svg);
  const nodes = el("g", {}, svg);
  const movers = el("g", {}, svg);
  const show = [];
  const play = (element, keyframes, delay, duration, easing = EASE) => show.push([element, keyframes, { delay, duration, easing, fill: "backwards" }]);
  const pop = (element, from, delay, duration = 700, easing = BOUNCE) =>
    play(element, [{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], delay, duration, easing);
  const stroke = (node, delay, duration) =>
    play(node, [{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], delay, duration);
  const line = (points, delay, duration, extra = "") => {
    const node = el("path", { d: path(points), class: `line ${extra}`, pathLength: 1 }, lines);
    if (extra.includes("dots")) play(node, [{ opacity: 0 }, { opacity: 1 }], delay, duration);
    else stroke(node, delay, duration);
    return node;
  };
  return { svg, nodes, movers, show, play, pop, stroke, line };
}

// Draws into `figure` with `draw(layout)`, which returns { svg, show }, and plays it
// the first time the figure is seen; its replay button, if it has one, plays it again.
// The layout is `wide` where the figure has 900px or more, `mid` (or else `wide`) where
// it has 560px or more, as in a post's column of words, and `tall` below that.
export function mount(figure, draw, wide, tall, mid = wide) {
  const replay = figure.querySelector(".replay");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const pick = () => (figure.clientWidth >= 900 ? wide : figure.clientWidth >= 560 ? mid : tall);
  let layout;
  let show = [];
  let running = [];
  let played = false;

  const stop = () => {
    for (const animation of running) animation.cancel();
    running = [];
  };
  // Starts it, or with `held`, sets it at its first frame to wait until it's seen.
  const start = (held = false) => {
    stop();
    running = show.map(([element, keyframes, timing]) => element.animate(keyframes, timing));
    if (held) for (const animation of running) animation.pause();
  };
  const render = () => {
    stop();
    figure.querySelector("svg")?.remove();
    layout = pick();
    const drawn = draw(layout());
    figure.insertBefore(drawn.svg, replay);
    show = drawn.show;
    if (replay) replay.hidden = still.matches;
    if (!still.matches && !played) start(true);
  };

  render();
  const seen = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      played = true;
      for (const animation of running) animation.play();
    },
    { threshold: 0.35 },
  );
  seen.observe(figure);
  replay?.addEventListener("click", () => {
    played = true;
    start();
  });
  new ResizeObserver(() => {
    if (pick() !== layout) render();
  }).observe(figure);
  still.addEventListener("change", () => {
    played = true;
    render();
  });
}
