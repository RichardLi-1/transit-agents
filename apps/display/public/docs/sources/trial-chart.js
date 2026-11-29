// The chart on /docs/sources/trial/: by day, the share of buses that left on time by
// the TTC's strict measure (never early, up to 5 minutes late), on the trial's two
// routes and across the whole TTC. A hairline follows the pointer, or the arrow keys,
// to the nearest day, and a readout gives both values. The same numbers are in the
// table under it.
//
// The data: the collector's daily counts from /v1/studies/lawrence-sunnybrook/timeline,
// November 8 to 27, 2026, the trial's full days so far when this was written.
const DAYS = [
  ["2026-11-08", 35, 34.3, 41.9], ["2026-11-09", 83, 25.3, 37.4], ["2026-11-10", 87, 29.9, 40.7],
  ["2026-11-11", 76, 22.4, 38.7], ["2026-11-12", 85, 22.4, 39.4], ["2026-11-13", 94, 26.6, 37.9],
  ["2026-11-14", 54, 29.6, 39.1], ["2026-11-15", 34, 41.2, 41.9], ["2026-11-16", 104, 44.2, 36.9],
  ["2026-11-17", 99, 43.4, 37], ["2026-11-18", 91, 47.3, 39.1], ["2026-11-19", 79, 45.6, 40.5],
  ["2026-11-20", 95, 47.4, 38.3], ["2026-11-21", 56, 50, 39.1], ["2026-11-22", 32, 62.5, 38.8],
  ["2026-11-23", 84, 56, 39.6], ["2026-11-24", 107, 47.7, 38], ["2026-11-25", 98, 46.9, 37.5],
  ["2026-11-26", 100, 43, 36.9], ["2026-11-27", 96, 40.6, 38],
].map(([date, buses, trial, network]) => ({ date, buses, trial, network }));

const SERIES = [
  { key: "trial", name: "New routes (52F and 11B)", cls: "s1" },
  { key: "network", name: "Whole TTC", cls: "s2" },
];

const NS = "http://www.w3.org/2000/svg";
const W = 680;
const H = 300;
const M = { top: 16, right: 96, bottom: 34, left: 40 };
const MAX = 80;
const x = (i) => M.left + (i * (W - M.left - M.right)) / (DAYS.length - 1);
const y = (v) => M.top + (1 - v / MAX) * (H - M.top - M.bottom);
const day = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric" });

function el(name, attributes, parent) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent?.append(node);
  return node;
}

function words(parent, at, text, attributes = {}) {
  const node = el("text", { x: at[0], y: at[1], ...attributes }, parent);
  node.textContent = text;
  return node;
}

const figure = document.getElementById("trial-chart");
const plot = figure.querySelector(".chart-plot");
const readout = figure.querySelector(".chart-readout");
const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg", "aria-hidden": "true", focusable: "false" }, plot);

// Recessive grid, every 20%, with its labels.
for (let v = 0; v <= MAX; v += 20) {
  el("line", { x1: M.left, x2: W - M.right, y1: y(v), y2: y(v), class: "chart-grid" }, svg);
  words(svg, [M.left - 8, y(v) + 4], `${v}%`, { class: "chart-tick", "text-anchor": "end" });
}
// A date at the start of each week, and the last day.
for (const i of [0, 7, 14, DAYS.length - 1]) words(svg, [x(i), H - 10], day(DAYS[i].date), { class: "chart-tick", "text-anchor": "middle" });

// The lines, each with a dot and its last value at its end. The two values are pushed
// apart when their lines end close together, so neither covers the other.
const last = DAYS.at(-1);
const ends = SERIES.map((s) => y(last[s.key]));
const apart = 16 - Math.abs(ends[0] - ends[1]);
if (apart > 0) {
  const upper = ends[0] < ends[1] ? 0 : 1;
  ends[upper] -= apart / 2;
  ends[1 - upper] += apart / 2;
}
SERIES.forEach((s, k) => {
  el("path", { d: DAYS.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d[s.key]).toFixed(1)}`).join(" "), class: `chart-line ${s.cls}` }, svg);
  el("circle", { cx: x(DAYS.length - 1), cy: y(last[s.key]), r: 4.5, class: `chart-dot ${s.cls}` }, svg);
  words(svg, [x(DAYS.length - 1) + 12, ends[k] + 4], `${Math.round(last[s.key])}%`, { class: "chart-end" });
});

// The hairline and the readout follow the nearest day.
const hair = el("line", { y1: M.top, y2: H - M.bottom, class: "chart-hair", visibility: "hidden" }, svg);
const marks = SERIES.map((s) => el("circle", { r: 5, class: `chart-dot ${s.cls}`, visibility: "hidden" }, svg));
let current = -1;

function show(i) {
  current = i;
  const d = DAYS[i];
  hair.setAttribute("x1", x(i));
  hair.setAttribute("x2", x(i));
  hair.setAttribute("visibility", "visible");
  SERIES.forEach((s, k) => {
    marks[k].setAttribute("cx", x(i));
    marks[k].setAttribute("cy", y(d[s.key]));
    marks[k].setAttribute("visibility", "visible");
  });
  readout.querySelector(".when").textContent = `${day(d.date)}, ${d.buses} buses checked on the new routes`;
  readout.querySelector(".v1").textContent = `${d.trial}%`;
  readout.querySelector(".v2").textContent = `${d.network}%`;
  readout.hidden = false;
  const left = (x(i) / W) * plot.clientWidth;
  readout.style.left = `${Math.min(Math.max(left, 90), plot.clientWidth - 90)}px`;
}

function hide() {
  current = -1;
  hair.setAttribute("visibility", "hidden");
  for (const m of marks) m.setAttribute("visibility", "hidden");
  readout.hidden = true;
}

plot.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  const at = ((event.clientX - box.left) / box.width) * W;
  const i = Math.round(((at - M.left) / (W - M.left - M.right)) * (DAYS.length - 1));
  show(Math.min(DAYS.length - 1, Math.max(0, i)));
});
plot.addEventListener("pointerleave", hide);
plot.addEventListener("focus", () => show(current < 0 ? DAYS.length - 1 : current));
plot.addEventListener("blur", hide);
plot.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  show(Math.min(DAYS.length - 1, Math.max(0, (current < 0 ? DAYS.length - 1 : current) + (event.key === "ArrowRight" ? 1 : -1))));
});

// The same numbers, as a table.
const body = figure.querySelector("tbody");
for (const d of DAYS) {
  const row = document.createElement("tr");
  for (const [i, text] of [day(d.date), `${d.buses}`, `${d.trial}%`, `${d.network}%`].entries()) {
    const cell = document.createElement(i ? "td" : "th");
    if (!i) cell.scope = "row";
    else cell.className = "num";
    cell.textContent = text;
    row.append(cell);
  }
  body.append(row);
}
