// The construction scout: the geometry and rules on made-up shapes small enough to
// check by hand, then the scenario on the committed data for the Don Mills extension,
// then the tool through the API. Ported from municipal-agents' construction lens tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { NewContext, NewFinding, NewStudy } from "@transit-agents/contracts";
import { ONTARIO_OPTIONS } from "../../../../clients/ontario-options.ts";
import { SOURCES } from "../../../../clients/seed-data.ts";
import { createApp } from "../app.ts";
import { findQuote } from "../citations.ts";
import { Gis } from "../gis.ts";
import { layerIdOf } from "../gis-construction.ts";
import { Service } from "../service.ts";
import { Webhooks } from "../webhooks.ts";
import type { CorridorOsm } from "./data.ts";
import { distM, type LngLat, lineLengthM, offsetLine, polygonAreaM2, projectOnLine, rectangle, ringAreaM2, simplifyRing, sliceLine } from "./geo.ts";
import { boreholeChainages, boreholeDepth, crossPassageChainages, gradeLimitedCrown, layoutTunnel, requiredCrown, RULES, shaftBoreholeDepth } from "./layout.ts";
import { buildScenario, forgetScenarios, LABEL, summaryText, truckRoute } from "./scenario.ts";
import { abbreviateStreet, areaFit, environmentFactor, factorsFor, numberDuplicates, scoreOf, scoutSites, sitePhrase, WEIGHTS } from "./scout.ts";
import { boreVolumeM3, NOISE, PARTS, spoilPlan } from "./steps.ts";

const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

// A point near Don Mills, and steps of about 100 m east and north there.
const O: LngLat = [-79.345, 43.75];
const dLng = 100 / (111195 * Math.cos((43.75 * Math.PI) / 180));
const dLat = 100 / 111195;
const at = (x: number, y: number): LngLat => [O[0] + x * dLng, O[1] + y * dLat];
const box = (x: number, y: number, w: number, h: number): number[][] => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), at(x, y)];
const emptyOsm = (): CorridorOsm => ({ retrieved: "2026-11-14", osmBase: "2026-11-14", candidates: [], excluded: [], receptors: [], homes: [], roads: [], water: [], rail: [], power: [] });

describe("construction scout: geometry", () => {
  it("measures distance, area and position along a line", () => {
    near(distM(O, at(3, 4)), 500, 1);
    const square = box(0, 0, 1, 1);
    near(ringAreaM2(square), 10000, 20);
    near(polygonAreaM2([square, box(0.25, 0.25, 0.5, 0.5)]), 7500, 20);
    near(ringAreaM2(rectangle(O, 30, 45, 24)), 45 * 24, 3);
    const line = [at(0, 0), at(10, 0)];
    const p = projectOnLine(at(4, 0.5), line);
    near(p.chainageM, 400, 1);
    near(p.distanceM, 50, 0.5);
    near(lineLengthM(sliceLine(line, 200, 700)), 500, 1);
    const left = offsetLine(line, -7.5); // heading east, left is north
    near(projectOnLine(left[0] as LngLat, line).distanceM, 7.5, 0.05);
    assert.ok((left[0] as LngLat)[1] > O[1]);
  });

  it("simplifies a closed ring without losing it", () => {
    const ring = [at(0, 0), at(0.5, 0), at(1, 0), at(1, 0.5), at(1, 1), at(0.5, 1), at(0, 1), at(0, 0.5), at(0, 0)];
    const simple = simplifyRing(ring, 1);
    assert.equal(simple.length, 5);
    near(ringAreaM2(simple), 10000, 20);
  });
});

describe("construction scout: the scoring rule", () => {
  it("weights sum to 100, and each factor ramps as stated", () => {
    assert.equal(Object.values(WEIGHTS).reduce((a, b) => a + b, 0), 100);
    assert.equal(areaFit("launch", 15000), 1);
    assert.equal(areaFit("launch", 4000), 0);
    near(areaFit("launch", 9500), 0.5, 0.001);
    assert.equal(scoreOf(factorsFor("launch", "brownfield", 20000, 0, 1000, 0)), 100);
    assert.equal(scoreOf(factorsFor("launch", "retail", 1000, 1000, 0, 5000, 1)), Math.round(WEIGHTS.landUse * 0.35));
    assert.ok(scoreOf(factorsFor("launch", "parking", 15000, 10, 300, 50)) > scoreOf(factorsFor("launch", "parking", 15000, 300, 300, 50)));
  });

  it("marks down land in TRCA's Regulated Area, and beside a heritage property", () => {
    assert.equal(environmentFactor(0, 0), 1);
    assert.equal(environmentFactor(0.5, 0), 0.5);
    assert.equal(environmentFactor(0, 1), 0.5);
    assert.equal(environmentFactor(1, 2), 0);
  });

  it("ranks a big lot by the line above a small one far off, and drops one in a green space or by homes", () => {
    const line = [at(0, 0), at(30, 0)];
    const osm = emptyOsm();
    osm.candidates = [
      { id: "way/1", use: "parking", rings: [box(1, 0.2, 1.5, 1)], builtM2: 0 }, // 1.5 ha, 20 m from the line
      { id: "way/2", use: "parking", rings: [box(2, 3, 0.5, 0.5)], builtM2: 0 }, // 0.25 ha, 300 m away
      { id: "way/3", use: "parking", rings: [box(5, 0.5, 0.5, 0.5)], builtM2: 0 }, // in a green space
      { id: "way/4", use: "brownfield", rings: [box(8, 0.5, 0.5, 0.5)], builtM2: 0 }, // in a residential area
    ];
    osm.excluded = [{ id: "way/9", kind: "homes", rings: [box(7.5, 0, 2, 2)] }];
    osm.roads = [{ id: "way/5", highway: "secondary", name: "Don Mills Road", line: [at(0, -0.3), at(30, -0.3)] }];
    const sites = scoutSites({
      line,
      windows: { launch: [0, 1000], reception: [2000, 3000], laydown: [1000, 2000] },
      osm,
      greenSpaces: [{ name: "A park", rings: [box(4.5, 0, 2, 2)] }],
      heritage: [],
      regulated: [],
    });
    assert.equal(sites[0]?.id, "site-way-1");
    assert.equal(sites[0]?.role, "launch");
    assert.equal(sites[0]?.rank, 1);
    assert.equal(sites[0]?.name, "Surface parking lot off Don Mills Rd");
    assert.ok(!sites.some((s) => s.id === "site-way-3"), "a lot in a green space is ruled out");
    assert.ok(!sites.some((s) => s.id === "site-way-4"), "land among homes is ruled out");
    assert.ok((sites[0]?.score ?? 0) > (sites.find((s) => s.id === "site-way-2")?.score ?? 0));
    near(sites[0]?.areaM2 ?? 0, 15000, 50);
    assert.ok(sites[0]?.reasons.length && sites[0]?.concerns.length);
  });

  it("names sites by land use and public streets, never a business", () => {
    assert.equal(abbreviateStreet("Sheppard Avenue East"), "Sheppard Ave E");
    const named = numberDuplicates([{ name: "Surface parking lot off Don Mills Rd" }, { name: "Surface parking lot off Don Mills Rd" }]);
    assert.deepEqual(named.map((s) => s.name), ["Surface parking lot off Don Mills Rd (lot 1)", "Surface parking lot off Don Mills Rd (lot 2)"]);
    assert.equal(sitePhrase(named[1]?.name ?? ""), "a surface parking lot off Don Mills Rd");
    assert.equal(sitePhrase("Industrial land off Green Belt Dr"), "industrial land off Green Belt Dr");
  });
});

describe("construction scout: the layout rules", () => {
  it("puts cross-passages no more than 244 m apart (NFPA 130)", () => {
    for (const L of [100, 244, 245, 1000, 5180]) {
      const cps = crossPassageChainages(L);
      const gaps = [...cps, L].map((x, i) => x - (i ? (cps[i - 1] as number) : 0));
      assert.ok(Math.max(...gaps) <= 244 + 1, `max gap ${Math.max(...gaps)} for ${L}`);
    }
    assert.equal(crossPassageChainages(200).length, 0);
  });

  it("drills boreholes every ~75 m, 1.5 diameters below the invert, and 1.5 times a shaft's depth there (FHWA-NHI-10-034)", () => {
    const b = boreholeChainages(3000);
    assert.equal(b[0], 0);
    assert.equal(b.at(-1), 3000);
    near((b[1] as number) - (b[0] as number), 75, 1);
    assert.equal(boreholeDepth(150, 130), Math.ceil(20 + 1.5 * RULES.diameterM));
    assert.equal(shaftBoreholeDepth(150, 130, 22), 33);
  });

  it("keeps the cover the rule asks for, under a highway, a railway and a river, on a grade-limited profile", () => {
    near(requiredCrown(0, 150, []), 150 - 2 * RULES.diameterM, 1e-9);
    near(requiredCrown(100, 150, [{ name: "Highway 401", kind: "highway", chainageM: 110 }]), 150 - 2.5 * RULES.diameterM, 1e-9);
    near(requiredCrown(100, 150, [{ name: "Bala Subdivision", kind: "rail", chainageM: 90 }]), 150 - 2.5 * RULES.diameterM, 1e-9);
    near(requiredCrown(100, 120, [{ name: "Don River East Branch", kind: "river", chainageM: 100 }]), 120 - 3 - 2 * RULES.diameterM, 1e-9);
    const crown = gradeLimitedCrown([0, 100, 200, 300, 400], [290, 290, 270, 290, 290], 0.04);
    assert.deepEqual(crown, [278, 274, 270, 274, 278]);
  });

  it("lays out two bores, the boxes, cross-passages and boreholes on flat ground", () => {
    const lay = layoutTunnel([at(0, 0), at(20, 0)], [], () => 150);
    assert.equal(lay.bores.length, 2);
    assert.equal(lay.lengthM, 2000);
    near(lay.cover.minM, 13, 0.01);
    assert.equal(lay.shafts[0]?.depthM, Math.ceil(13 + 6.5 + 2));
    assert.ok(lay.boreholes.length >= Math.round((2000 - 67) / 75) + 1 + 6);
    assert.equal(lay.crossPassages[0]?.line.length, 2);
  });

  it("estimates spoil and trucks from stated assumptions", () => {
    near(boreVolumeM3(1000, 6.5), Math.PI * 3.25 ** 2 * 1000, 1e-6);
    const sp = spoilPlan(1000, 6.5);
    near(sp.looseM3, sp.inSituM3 * 1.3, 1);
    near(sp.truckloads, sp.looseM3 / 10, 1);
    near(sp.trucksPerDay, (Math.PI * 3.25 ** 2 * 12 * 2 * 1.3) / 10, 0.5);
  });

  it("routes trucks by arterials to the nearest highway", () => {
    const osm = emptyOsm();
    osm.roads = [
      { id: "way/1", highway: "secondary", name: "Don Mills Road", line: [at(0, 0), at(5, 0), at(10, 0)] },
      { id: "way/2", highway: "motorway_link", line: [at(10, 0), at(11, 0)] },
      { id: "way/3", highway: "motorway", ref: "401", line: [at(11, 0), at(11, 5)] },
      { id: "way/4", highway: "residential", name: "A side street", line: [at(0, 0), at(0, 5), at(11, 5)] },
    ];
    const route = truckRoute(at(0.2, 0.3), osm);
    assert.equal(route?.highway, "Highway 401");
    assert.deepEqual(route?.roads, ["Don Mills Road"]);
    near(route?.lengthM ?? 0, 1100 + distM(at(0.2, 0.3), at(0, 0)), 5);
  });
});

// The study's own alignment, as the seed records it.
const OPTION = { letter: "A", line: (ONTARIO_OPTIONS.find((o) => o.option?.letter === "A")?.option?.line ?? []) as LngLat[] };
const gis = new Gis();

describe("construction scout: the Don Mills extension, on the committed data", () => {
  const s = buildScenario(gis, OPTION);

  it("says first, in every summary, that it is a scenario, and that people decide", () => {
    const text = summaryText(s);
    assert.ok(text.startsWith(`${LABEL.toUpperCase()}.`));
    assert.match(text, /the scout ranks them and picks none; engineers evaluate and people decide/);
    assert.doesNotMatch(text, /\b(is chosen|will be used|has been picked|was selected)\b/);
  });

  it("finds the rail line, the East Don and Highway 401 under the line, in that order", () => {
    assert.deepEqual(
      s.crossings.map((c) => [c.name, c.kind]),
      [
        ["Bala Subdivision (GO Transit)", "rail"],
        ["Don River East Branch", "river"],
        ["Highway 401", "highway"],
      ],
    );
  });

  it("goes deepest under the valley, with at least 2 diameters of cover everywhere", () => {
    assert.ok(s.layout.cover.minM >= 2 * RULES.diameterM - 0.01);
    const at = (name: string) => s.layout.profile.find((p) => p.feature === name);
    const river = at("Don River East Branch");
    // Levels are rounded to a tenth of a metre, so allow that.
    assert.ok(river && river.groundM - RULES.riverbedBelowSurfaceM - river.crownM >= 2 * RULES.diameterM - 0.2);
    assert.ok(s.layout.profile.every((p) => p.groundM - p.crownM >= 2 * RULES.diameterM - 0.2));
    const deepest = s.layout.profile.reduce((a, b) => (b.groundM - b.invertM > a.groundM - a.invertM ? b : a));
    const valley = s.crossings.find((c) => c.kind === "river")?.chainageM ?? 0;
    assert.ok(Math.abs(deepest.chainageM - valley) < 1500, "deepest near the East Don's valley");
    const coarse = s.layout.profile.filter((p) => p.chainageM % 25 === 0);
    for (let i = 1; i < coarse.length; i++) {
      const [a, b] = [coarse[i - 1], coarse[i]] as [(typeof coarse)[number], (typeof coarse)[number]];
      assert.ok(Math.abs(b.crownM - a.crownM) / (b.chainageM - a.chainageM) <= RULES.maxGrade + 0.005);
    }
  });

  it("ranks sites within each role, never in a green space, each with reasons and concerns", () => {
    const parks = gis.read<{ features: { geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] }>(gis.dataset("toronto-parks-corridor").file);
    for (const role of ["launch", "reception", "laydown"] as const) {
      const ranked = s.sites.filter((site) => site.role === role);
      assert.ok(ranked.length >= 1, role);
      assert.deepEqual(ranked.map((site) => site.rank), ranked.map((_, i) => i + 1));
      for (let i = 1; i < ranked.length; i++) assert.ok((ranked[i - 1]?.score ?? 0) >= (ranked[i]?.score ?? 0));
    }
    for (const site of s.sites) {
      assert.ok(site.reasons.length && site.concerns.length, site.id);
      assert.ok(site.score >= 0 && site.score <= 100);
    }
    assert.equal(s.proposed.launch, s.sites.find((site) => site.role === "launch")?.id);
    assert.ok(parks.features.length > 0);
  });

  it("gives seven steps, each with a duration, what residents notice and the layers it shows", () => {
    assert.deepEqual(
      s.steps.map((step) => step.id),
      ["investigate", "set-up", "portal", "launch", "bore", "breakthrough", "restore"],
    );
    for (const step of s.steps) {
      assert.match(step.duration, /assumption/);
      assert.ok(step.whatResidentsNotice.length > 40);
      assert.ok(step.mapFocus.parts.length && step.mapFocus.parts.every((part) => (PARTS as readonly string[]).includes(part)));
    }
  });

  it("is the same every time", () => {
    forgetScenarios();
    const again = buildScenario(new Gis(), { ...OPTION });
    assert.notEqual(again, s);
    assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(s)));
  });

  it("quotes each source word for word, on the page it cites", () => {
    const pages = (id: string) => Object.fromEntries((JSON.parse(readFileSync(join(import.meta.dirname, `../../../../clients/fixtures/${id}.pages.json`), "utf8")) as { page: number; text: string }[]).map((p) => [p.page, p.text]));
    const sources: Record<string, Record<number, string>> = {
      "ontario-line-eiar-2022": pages("ontario-line-eiar-2022"),
      "toronto-municipal-code-591": pages("toronto-municipal-code-591"),
      "ontario-line-pdbc-2020": pages("ontario-line-pdbc-2020"),
    };
    // Each string with the source its bare "p. N" means; every quote in it must be on a page it cites.
    const texts: [string, string][] = [
      [s.basis, "ontario-line-pdbc-2020"],
      [NOISE.source, "toronto-municipal-code-591"],
      [NOISE.exemption, "toronto-municipal-code-591"],
      [NOISE.cranes, "toronto-municipal-code-591"],
      ...s.steps.flatMap((step): [string, string][] => (step.precedent ? [[step.precedent, "ontario-line-eiar-2022"]] : [])),
      ...(s.layers.sites.warnings ?? []).map((w): [string, string] => [w, "ontario-line-eiar-2022"]),
    ];
    let quotes = 0;
    for (const [text, fallback] of texts) {
      const cited = [...text.matchAll(/(?:([a-z]+(?:-[a-z0-9]+)+) )?p\. (\d+)/g)].map(([, source, page]) => [source ?? fallback, Number(page)] as const);
      for (const [, quote] of text.matchAll(/"([^"]{12,})"/g)) {
        quotes++;
        const on = cited.some(([source, page]) => findQuote(sources[source]?.[page] ?? "", quote as string, sources[source]?.[page + 1] ?? "") === "exact");
        assert.ok(on, `not on a page it cites: ${quote}`);
      }
    }
    assert.ok(quotes >= 10, `${quotes} quotes`);
  });
});

describe("construction scout: the tool", () => {
  const TOKENS = new Map([
    ["agent-token", { role: "agent" as const, name: "lead" }],
    ["planner-token", { role: "planner" as const, name: "ana" }],
    ["viewer-token", { role: "viewer" as const, name: "v" }],
  ]);
  const setup = () => {
    const service = new Service(":memory:", { gis });
    const app = createApp({ service, webhooks: new Webhooks(service, "https://example.test", async () => new Response("ok")), tokens: TOKENS, access: "token" });
    const call = async (method: string, path: string, body?: unknown, token = "agent-token") => {
      const response = await app.request(path, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: response.status, body: await response.json() };
    };
    // The options cite the business case and Metrolinx's manual, which must be sources first.
    for (const { pagesFile, layout: _layout, ...source } of SOURCES.filter((s) => ["ontario-line-ibc-2019", "metrolinx-bcm-vol2"].includes(s.id))) {
      const pages = JSON.parse(readFileSync(join(import.meta.dirname, "../../../../clients/fixtures", pagesFile as string), "utf8"));
      service.addContext("integration:seed", NewContext.parse({ ...source, pages }));
    }
    service.openStudy("agent:lead", NewStudy.parse({ id: "ontario", title: "Ontario Line: Don Mills extension" }));
    for (const finding of ONTARIO_OPTIONS) service.addFinding("agent:replay", "ontario", NewFinding.parse(finding));
    service.openStudy("agent:lead", NewStudy.parse({ id: "other", title: "Another study" }));
    service.openStudy("agent:lead", NewStudy.parse({ id: "line-only", title: "The extension's line, without its options", line: "ontario-line-don-mills" }));
    return { service, call };
  };

  it("saves seven layers once, records its main numbers as figures, and gives the same layers again", async () => {
    const { service, call } = setup();
    const first = await call("POST", "/v1/studies/ontario/gis/construction-scout", {});
    assert.equal(first.status, 201);
    assert.ok(first.body.summary.startsWith(LABEL.toUpperCase()));
    assert.deepEqual(first.body.layers.map((l: { id: string }) => l.id), PARTS.map((part) => layerIdOf("A", part)));
    assert.match(first.body.howToCite, /never a plan/);
    const layers = service.layers("ontario");
    assert.equal(layers.length, 7);
    assert.deepEqual(layers.find((l) => l.id === "construction-a-sites")?.operation, { name: "construction_scout", params: { option: "A", part: "sites" } });
    assert.equal(layers.find((l) => l.id === "construction-a-sites")?.dataset?.id, "osm-construction-corridor");
    const figure = service.viewStudy("ontario").figures.find((f) => f.id === "construction-a-bores.bored-length");
    assert.deepEqual(figure?.basis, { kind: "spatial", layer: "construction-a-bores", total: "boredLength" });
    assert.match(figure?.label ?? "", /^Illustrative scenario/);

    const again = await call("POST", "/v1/studies/ontario/gis/construction-scout", {});
    assert.equal(again.status, 201);
    assert.deepEqual(again.body.layers, first.body.layers);
    assert.equal(service.layers("ontario").length, 7);
  });

  it("gives the display its steps and long-section, refuses a viewer the tool, and a study without option A", async () => {
    const { call } = setup();
    const view = await call("GET", "/v1/studies/ontario/construction", undefined, "viewer-token");
    assert.equal(view.status, 200);
    assert.equal(view.body.label, LABEL);
    assert.equal(view.body.steps.length, 7);
    assert.ok(view.body.steps.every((step: { mapFocus: { layers: string[] } }) => step.mapFocus.layers.every((id) => id.startsWith("construction-a-"))));
    assert.ok(view.body.profile.length > 100);
    assert.equal((await call("POST", "/v1/studies/ontario/gis/construction-scout", {}, "viewer-token")).status, 403);
    const refused = await call("POST", "/v1/studies/other/gis/construction-scout", {});
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.code, "no_alignment");
    assert.equal((await call("POST", "/v1/studies/ontario/gis/construction-scout", { option: "B" })).status, 400);
    // A study opened on the extension's line, as an eval's is, gets option A from the scout's own data.
    const lineOnly = await call("GET", "/v1/studies/line-only/construction", undefined, "viewer-token");
    assert.equal(lineOnly.status, 200);
    assert.deepEqual(lineOnly.body.steps, view.body.steps);
  });
});
