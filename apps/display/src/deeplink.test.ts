// deeplink.js, in the landing's head: a link to a study from before the app moved to
// /app, such as /#ontario-line-don-mills, goes on to the app with its query.
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

const script = new URL("../public/deeplink.js", import.meta.url).href;
let runs = 0;

// The landing opened at / with this query and hash: where it went, and whether it
// told track.js it was leaving.
async function open(search: string, hash: string) {
  const went: string[] = [];
  Object.assign(globalThis, { location: { search, hash, replace: (url: string) => went.push(url) } });
  await import(`${script}?${runs++}`);
  return { went, leaving: (globalThis as { __leaving?: boolean }).__leaving === true };
}

describe("deeplink.js, which sends old links to a study on to the app", () => {
  afterEach(() => {
    const scope = globalThis as { location?: unknown; __leaving?: boolean };
    delete scope.location;
    delete scope.__leaving;
  });

  it("opens the study in the app", async () => {
    assert.deepEqual(await open("", "#ontario-line-don-mills"), { went: ["/app/#ontario-line-don-mills"], leaving: true });
  });

  it("keeps the query, so ?m and ?nointro still work", async () => {
    assert.deepEqual(await open("?m&nointro", "#lawrence-sunnybrook"), { went: ["/app/?m&nointro#lawrence-sunnybrook"], leaving: true });
  });

  it("leaves the landing alone without a hash", async () => {
    assert.deepEqual(await open("?m", ""), { went: [], leaving: false });
  });
});
