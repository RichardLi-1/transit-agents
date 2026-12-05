// The live strip under the title of /docs/sources/trial/: how many 52F and 11B buses are
// running right now, and what share of those the collector checked today left on time
// by the main measure. It reads the API every 30 seconds, as often as the collector
// reads the TTC's live map, and stops while the tab is hidden. If the API can't be
// reached at first, the strip stays hidden; if it drops later, the last numbers stay.
const STUDY = "lawrence-sunnybrook";
const PATTERNS = ["52F", "11B"];
const ROUTES = [...new Set(PATTERNS.map((pattern) => pattern.match(/^\d+/)[0]))];
const EVERY = 30_000;
const COUNT_MS = 700;

const strip = document.getElementById("live");
const field = (name) => strip.querySelector(`[data-live="${name}"]`);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let loaded = false;
let next = 0;
let busy = false;

async function json(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

// A number counts from what it showed to what it is now, and glows while it changes.
function show(name, value, format = String) {
  const node = field(name);
  const from = Number(node.dataset.value ?? 0);
  if (node.dataset.value !== undefined && from === value) return;
  node.dataset.value = String(value);
  if (calm.matches) {
    node.textContent = format(value);
    return;
  }
  node.classList.remove("changed");
  void node.offsetWidth;
  node.classList.add("changed");
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / COUNT_MS);
    node.textContent = format(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function refresh() {
  if (busy) return;
  busy = true;
  clearTimeout(next);
  try {
    const [timeline, vehicles] = await Promise.all([
      json(`/v1/studies/${STUDY}/timeline`),
      json(`/v1/live/vehicles?routes=${ROUTES.join(",")}`),
    ]);
    const today = timeline.measured.days.find((day) => day.date === timeline.today);
    const running = vehicles.filter((vehicle) => PATTERNS.includes(vehicle.pattern)).length;

    show("running", running);
    field("noun").textContent = running === 1 ? "bus" : "buses";
    field("shares").hidden = !today?.departures;
    if (today?.departures) show("share", Math.round((100 * today.onTimeStandard) / today.departures), (n) => `${n}%`);

    loaded = true;
    strip.classList.remove("pending");
    strip.removeAttribute("aria-hidden");
  } catch {
    if (!loaded) strip.hidden = true;
  }
  busy = false;
  if (!document.hidden && !strip.hidden) next = setTimeout(refresh, EVERY);
}

// Hold its place while the first numbers load.
strip.hidden = false;
strip.classList.add("pending");
strip.setAttribute("aria-hidden", "true");
refresh();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearTimeout(next);
  else if (!strip.hidden) refresh();
});
