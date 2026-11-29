import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSample, ownStudies, randomSuffix, stateOf, studyIdFor } from "./studies.ts";

const study = (id: string, openedBy: string, openedAt = "2026-11-01T00:00:00Z") => ({ id, openedBy, openedAt, findings: [], checks: [] });

describe("studies", () => {
  it("are samples when the scripted replay opened them, and otherwise someone's own, newest first", () => {
    const studies = [study("ontario", "agent:replay"), study("finch", "guest:abc", "2026-11-02T00:00:00Z"), study("queen", "planner:ana", "2026-11-03T00:00:00Z")];
    assert.deepEqual(studies.map(isSample), [true, false, false]);
    assert.deepEqual(ownStudies(studies).map((s) => s.id), ["queen", "finch"]);
    // A study from an older service, with no opener, is nobody's sample.
    assert.equal(isSample({}), false);
  });

  it("say their state in a word", () => {
    assert.equal(stateOf(study("a", "x")), "Open");
    assert.equal(stateOf({ ...study("a", "x"), checks: [{ status: "unverified" }] } as never), "Awaiting a planner");
    assert.equal(stateOf({ ...study("a", "x"), decision: { outcome: "reject" } } as never), "Not adopted");
  });

  it("are opened under an id from the title that the service takes, numbered when taken", () => {
    const slug = /^[a-z0-9][a-z0-9.-]{0,62}$/;
    assert.equal(studyIdFor("Bus lanes on Finch West", []), "bus-lanes-on-finch-west");
    assert.equal(studyIdFor("Côte-des-Neiges: 165 & 166!", []), "cote-des-neiges-165-166");
    assert.equal(studyIdFor("Bus lanes", ["bus-lanes", "bus-lanes-2"]), "bus-lanes-3");
    assert.equal(studyIdFor("???", []), "study");
    assert.equal(studyIdFor("Bus lanes", ["bus-lanes"], "k3f9"), "bus-lanes-k3f9");
    const long = studyIdFor("A very long title ".repeat(10), [], randomSuffix());
    assert.match(long, slug);
    assert.ok(long.length <= 63);
    assert.match(randomSuffix(), /^[a-z0-9]{4}$/);
  });
});
