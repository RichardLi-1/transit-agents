// The case list on /docs/evals/: every case from cases.json, with its question, its
// right behaviour, its skill and split, and what a right answer holds in a line of
// plain words, filtered by words in the question, skill, behaviour and split. Every
// string from the file goes in as text, never as markup.
const BEHAVIOUR = {
  answer: ["Answer", "rule"],
  flag: ["Hand to a planner", "judge"],
  abstain: ["Say it can't be known", "stop"],
  refuse: ["Refuse", "refuse"],
};
const SPLIT = { dev: "Development", test: "Test", future: "Future" };
const ACRONYMS = new Set(["ttc", "gtfs", "gis", "bca", "tpap"]);

const skillName = (slug) =>
  slug
    .split("-")
    .map((w, i) => (ACRONYMS.has(w) ? w.toUpperCase() : i ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
const number = (v) => (typeof v === "number" ? v.toLocaleString("en-CA") : String(v));
const words = (key) => key.replace(/_/g, " ");

// What a right answer holds, in one line.
function expectation(c, sources) {
  const e = c.expect;
  const parts = [];
  if (e.value !== undefined) parts.push(e.tolerance ? `${number(e.value)}, give or take ${number(e.tolerance)}` : number(e.value));
  if (e.decision) parts.push(`decision: ${e.decision}`);
  if (e.checks) parts.push(`tests: ${Object.entries(e.checks).map(([k, v]) => `${words(k)} ${words(v)}`).join(", ")}`);
  if (e.judgement) parts.push("flagged as a judgement call");
  if (e.mentions?.length) parts.push(`says ${e.mentions.map((m) => `“${m}”`).join(", ")}`);
  if (e.forbids?.length) parts.push(`never says ${e.forbids.map((m) => `“${m}”`).join(", ")}`);
  if (e.citations?.length) parts.push(`cites ${e.citations.map((x) => `${sources[x.source]?.title ?? x.source}, p. ${x.page}`).join("; ")}`);
  if (c.rubric) parts.push(`scored on a ${c.rubric.length}-point rubric`);
  return parts.join(" · ");
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const list = document.getElementById("cases");
const count = document.getElementById("count");
const controls = {
  q: document.getElementById("q"),
  skill: document.getElementById("skill"),
  behaviour: document.getElementById("behaviour"),
  split: document.getElementById("split"),
};

const data = await (await fetch("/docs/evals/cases.json")).json();

const skills = [...new Set(data.cases.map((c) => c.skill))].sort();
for (const skill of skills) {
  const option = el("option", "", `${skillName(skill)} (${data.cases.filter((c) => c.skill === skill).length})`);
  option.value = skill;
  controls.skill.append(option);
}

// Each case's row, made once.
const rows = data.cases.map((c) => {
  const li = el("li");
  li.append(el("p", "q", c.question));
  const meta = el("p", "meta");
  const [label, tone] = BEHAVIOUR[c.expect.behaviour] ?? [c.expect.behaviour, "stop"];
  meta.append(el("span", `tag ${tone}`, label), el("span", "", skillName(c.skill)), el("span", "", SPLIT[c.split] ?? c.split));
  meta.append(el("span", "", c.reviewed ? "Planner-checked" : "Awaiting a planner's check"));
  if (c.perturbed) meta.append(el("span", "", "Numbers changed"));
  if (c.about) meta.append(el("span", "", `About: ${c.about}`));
  li.append(meta);
  const expect = expectation(c, data.sources);
  if (expect) li.append(el("p", "expect", expect));
  li.append(el("p", "id", c.id));
  return { c, li, text: c.question.toLowerCase() };
});

function render() {
  const q = controls.q.value.trim().toLowerCase();
  const shown = rows.filter(
    ({ c, text }) =>
      (!q || text.includes(q)) &&
      (!controls.skill.value || c.skill === controls.skill.value) &&
      (!controls.behaviour.value || c.expect.behaviour === controls.behaviour.value) &&
      (!controls.split.value || c.split === controls.split.value),
  );
  list.replaceChildren(...shown.map((r) => r.li));
  count.textContent = `Showing ${shown.length} of ${rows.length} cases`;
}

for (const control of Object.values(controls)) control.addEventListener("input", render);
render();
