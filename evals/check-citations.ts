// How well the service's citation check tells real citations from broken ones, with
// no model involved. The real ones are every figure and rule the seed studies cite;
// each is then broken in the ways agents get citations wrong, and run through the
// same two checks the service runs: findQuote, then checkValue.
//
// Usage: node evals/check-citations.ts [--json]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkValue, findQuote } from "../services/api/src/citations.ts";
import * as data from "../clients/seed-data.ts";
import * as ontario from "../clients/seed-ontario.ts";
import * as safety from "../clients/seed-safety.ts";

type Cited = { source: string; page: number; quote: string; value?: number };

const FIXTURES = join(import.meta.dirname, "../clients/fixtures");
const pages = new Map<string, Map<number, string>>();
function pageText(source: string, page: number): string | undefined {
  if (!pages.has(source)) {
    const file = JSON.parse(readFileSync(join(FIXTURES, `${source}.pages.json`), "utf8"));
    const list: { page: number; text: string }[] = Array.isArray(file) ? file : file.pages;
    pages.set(source, new Map(list.map((p) => [p.page, p.text])));
  }
  return pages.get(source)?.get(page);
}

const isCitation = (o: Record<string, unknown>): o is { contextId: string; page: number; quote: string } =>
  typeof o.contextId === "string" && typeof o.page === "number" && typeof o.quote === "string";

// Every citation in the seed data. A cited figure's comes with its value, which the
// service checks against the quote; a rule's, finding's or check's has none.
function collect(node: unknown, found: Cited[]): void {
  if (Array.isArray(node)) return node.forEach((item) => collect(item, found));
  if (!node || typeof node !== "object") return;
  const o = node as Record<string, unknown>;
  const basis = o.basis as Record<string, unknown> | undefined;
  if (basis?.kind === "cited" && isCitation(basis.citation as Record<string, unknown>)) {
    const c = basis.citation as { contextId: string; page: number; quote: string };
    found.push({ source: c.contextId, page: c.page, quote: c.quote, value: typeof o.value === "number" ? o.value : undefined });
    return;
  }
  if (isCitation(o)) {
    found.push({ source: o.contextId, page: o.page, quote: o.quote });
    return;
  }
  for (const child of Object.values(o)) collect(child, found);
}

const all: Cited[] = [];
collect([data, ontario, safety], all);
const seen = new Set<string>();
const cited = all.filter((c) => {
  const key = `${c.source}|${c.page}|${c.quote}|${c.value}`;
  if (seen.has(key) || pageText(c.source, c.page) === undefined) return false;
  seen.add(key);
  return true;
});

// The service's verdict on a citation: true if it would take it.
function accepts(c: Cited): boolean {
  const page = pageText(c.source, c.page);
  if (page === undefined) return false;
  const match = findQuote(page, c.quote, pageText(c.source, c.page + 1) ?? "");
  if (match === "none") return false;
  return c.value === undefined || checkValue(c.value, c.quote, match).ok;
}

// A different number that keeps its digits: 1680 becomes 1860.
function swapDigits(value: number): number | undefined {
  const digits = String(Math.abs(value)).split("");
  for (let i = digits.length - 2; i >= 0; i--) {
    const [a, b] = [digits[i] ?? "", digits[i + 1] ?? ""];
    if (/\d/.test(a) && /\d/.test(b) && a !== b) {
      digits[i] = b;
      digits[i + 1] = a;
      return Math.sign(value || 1) * Number(digits.join(""));
    }
  }
  return Math.abs(value) < 10 ? value + 1 : undefined;
}

// One word of four letters or more swapped for another, as a paraphrase would.
function reword(quote: string): string | undefined {
  const words = [...quote.matchAll(/\b[A-Za-z]{4,}\b/g)];
  if (!words.length) return undefined;
  const word = words[Math.floor(words.length / 2)];
  if (!word) return undefined;
  const instead = word[0].toLowerCase() === "about" ? "around" : "about";
  return quote.slice(0, word.index) + instead + quote.slice((word.index ?? 0) + word[0].length);
}

// The quote cut inside its last number of two digits or more: "of 1,680" becomes "of 1".
// Only where words come before it: the service takes no quote under 3 characters.
function cutNumber(c: Cited): Cited | undefined {
  const numbers = [...c.quote.matchAll(/\d[\d,.]*\d/g)];
  const last = numbers.at(-1);
  if (!last || (last.index ?? 0) < 3) return undefined;
  return { ...c, quote: c.quote.slice(0, (last.index ?? 0) + 1), value: Number(last[0][0]) };
}

const otherSource = (source: string) => {
  const ids = [...new Set(cited.map((c) => c.source))];
  return ids[(ids.indexOf(source) + 1) % ids.length] ?? source;
};

type Case = { name: string; broken: (c: Cited) => Cited | undefined };
const BROKEN: Case[] = [
  { name: "Made up: a sentence not in the source", broken: (c) => ({ ...c, quote: `The proposal is expected to deliver ${c.value ?? 100} new riders each week` }) },
  { name: "Wrong page: the next page but one", broken: (c) => (pageText(c.source, c.page + 2) ? { ...c, page: c.page + 2 } : undefined) },
  { name: "Wrong report: same page of another source", broken: (c) => ({ ...c, source: otherSource(c.source) }) },
  { name: "Swapped: digits of the number swapped", broken: (c) => (c.value === undefined ? undefined : ((v) => (v === undefined ? undefined : { ...c, value: v }))(swapDigits(c.value))) },
  { name: "Flipped: the sign reversed", broken: (c) => (c.value ? { ...c, value: -c.value } : undefined) },
  { name: "Reworded: one word changed", broken: (c) => ((q) => (q ? { ...c, quote: q } : undefined))(reword(c.quote)) },
  { name: "Cut: quote ends inside a number", broken: cutNumber },
];

const real = cited.filter(accepts).length;
const rows = BROKEN.map(({ name, broken }) => {
  const made = cited.map(broken).filter((c): c is Cited => c !== undefined);
  const refused = made.filter((c) => !accepts(c)).length;
  return { name, cases: made.length, refused };
});

const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(1)}%`;
const result = {
  real: { cases: cited.length, accepted: real },
  broken: rows,
  totalBroken: rows.reduce((sum, r) => sum + r.cases, 0),
  totalRefused: rows.reduce((sum, r) => sum + r.refused, 0),
};
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`Real citations accepted: ${real} of ${cited.length} (${pct(real, cited.length)})`);
  for (const r of rows) console.log(`${r.name}: refused ${r.refused} of ${r.cases} (${pct(r.refused, r.cases)})`);
  console.log(`All broken citations refused: ${result.totalRefused} of ${result.totalBroken} (${pct(result.totalRefused, result.totalBroken)})`);
}
