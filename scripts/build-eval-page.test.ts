import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { CANARY, OUT, evalPage } from "./build-eval-page.ts";

describe("the Evals page's data", () => {
  it("is up to date with evals/cases.jsonl", () => {
    assert.equal(readFileSync(OUT, "utf8"), evalPage(), "run node scripts/build-eval-page.ts");
  });

  it("carries the canary and every case, without the scorer's settings", () => {
    const page = JSON.parse(evalPage());
    assert.equal(page.canary, CANARY);
    const lines = readFileSync(new URL("../evals/cases.jsonl", import.meta.url), "utf8").split("\n").filter((l) => l.trim());
    assert.equal(page.cases.length, lines.length);
    for (const c of page.cases) {
      assert.ok(!("goldFrom" in c) && !("scorer" in c) && !("inputs" in c), c.id);
      for (const source of c.sources) assert.ok(page.sources[source], `${c.id} names ${source}`);
    }
  });
});
