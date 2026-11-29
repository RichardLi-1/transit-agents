import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { foldCredits, staysShown } from "./credits.ts";

const OSM = { text: "© OpenStreetMap contributors", url: "https://www.openstreetmap.org/copyright" };
const TTC = { text: "Toronto Transit Commission, via City of Toronto Open Data, Open Government Licence – Toronto", url: "https://open.toronto.ca/dataset/ttc-routes-and-schedules/" };
const POLICE = { text: "Toronto Police Service, via City of Toronto Open Data, Open Government Licence – Toronto", url: "https://open.toronto.ca/dataset/neighbourhood-crime-rates/" };
const CENSUS = { text: "Statistics Canada, Statistics Canada Open Licence", url: "https://www12.statcan.gc.ca/census-recensement/" };

describe("the map's credits", () => {
  it("keep OpenStreetMap's in view, by its name or its page", () => {
    assert.equal(staysShown(OSM), true);
    assert.equal(staysShown({ text: "Map data", url: "https://openstreetmap.org/copyright" }), true);
    assert.equal(staysShown(TTC), false);
    assert.equal(staysShown(CENSUS), false);
  });

  it("fold the rest, in the order asked", () => {
    const { all, shown, folded } = foldCredits([TTC, OSM, POLICE, CENSUS]);
    assert.deepEqual(all, [TTC, OSM, POLICE, CENSUS]);
    assert.deepEqual(shown, [OSM]);
    assert.deepEqual(folded, [TTC, POLICE, CENSUS]);
  });

  it("list each credit once, however many layers ask for it or however its spaces fall", () => {
    const { all } = foldCredits([TTC, { ...TTC, url: "https://open.toronto.ca/dataset/other/" }, OSM, { ...OSM, text: " © OpenStreetMap  contributors " }, CENSUS, TTC]);
    assert.deepEqual(all, [TTC, OSM, CENSUS]);
  });

  it("leave nothing to fold when OpenStreetMap's is all there is, and nothing at all for none", () => {
    assert.deepEqual(foldCredits([OSM]), { all: [OSM], shown: [OSM], folded: [] });
    assert.deepEqual(foldCredits([]), { all: [], shown: [], folded: [] });
    assert.deepEqual(foldCredits([{ text: "  ", url: "https://example.com/" }]).all, []);
  });
});
