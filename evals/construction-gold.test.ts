// Every construction-scout case's gold value is what the service's construction scout
// gives on the committed data, so rebuilt data that moves an answer fails here first.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { GOLD, gold } from "./construction-gold.ts";

type Case = { id: string; skill: string; split: string; review?: string; goldFrom?: string; study?: { line?: string }; expect: { behaviour: string; value?: number } };
const cases = readFileSync(join(import.meta.dirname, "cases.jsonl"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as Case)
  .filter((c) => c.skill === "construction-scout");

it("gives the skill at least 8 cases, in dev and test, with ones to abstain from and hand over, all awaiting a planner", () => {
  assert.ok(cases.length >= 8);
  assert.ok(cases.some((c) => c.split === "dev") && cases.some((c) => c.split === "test"));
  assert.ok(cases.some((c) => c.expect.behaviour === "abstain") && cases.some((c) => c.expect.behaviour === "flag"));
  assert.ok(cases.every((c) => c.review === "planner"));
});

it("gives each case's value from the construction scout, on a study opened on the extension's line", () => {
  const values = gold();
  const valued = cases.filter((c) => c.expect.value !== undefined);
  assert.deepEqual(valued.map((c) => c.id).sort(), Object.keys(GOLD).sort());
  for (const c of valued) {
    assert.equal(c.expect.value, values[c.id], c.id);
    assert.match(c.goldFrom ?? "", /construction-gold\.ts/, c.id);
    assert.equal(c.study?.line, "ontario-line-don-mills", c.id);
  }
});
