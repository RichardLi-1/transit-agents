import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cameraOf, drawing, isScenarioLayer, overview, PHASES, shifted, shortName, stage } from "./construction.ts";
import { toPoint } from "./map/projection.ts";

const scenario = {
  profile: [
    { chainageM: 0, groundM: 150, crownM: 137, invertM: 130.5 },
    { chainageM: 500, groundM: 130, crownM: 114, invertM: 107.5, feature: "Don River East Branch" },
    { chainageM: 1000, groundM: 150, crownM: 134, invertM: 127.5 },
  ],
  shafts: [
    { id: "launch" as const, chainageM: 22, depthM: 22, lengthM: 45, widthM: 24 },
    { id: "reception" as const, chainageM: 989, depthM: 25, lengthM: 22, widthM: 24 },
  ],
  boreholes: [{ id: "bh-1", chainageM: 45, depthM: 30 }],
  crossings: [{ name: "Don River East Branch", kind: "river" as const, chainageM: 500 }],
  crossPassages: [{ id: "cp-1", chainageM: 400 }],
  boredM: { from: 45, to: 978 },
};

describe("the construction scenario's panel", () => {
  it("knows the scout's layers by the operation that made them", () => {
    assert.equal(isScenarioLayer({ operation: { name: "construction_scout", params: {} } }), true);
    assert.equal(isScenarioLayer({ operation: { name: "buffer", params: {} } }), false);
    assert.equal(isScenarioLayer({}), false);
  });

  it("flies to a step's place, distance and heading, in the map's metres and radians", () => {
    const camera = cameraOf({ center: [-79.34, 43.75], distanceM: 1500, bearing: 90, pitch: 0.7 });
    assert.deepEqual([camera.x, camera.y], toPoint(43.75, -79.34));
    assert.equal(camera.distance, 1500);
    assert.ok(Math.abs(camera.bearing - Math.PI / 2) < 1e-9);
  });

  it("moves the camera so its place shows left of a panel covering the map's right", () => {
    const north = { x: 0, y: 0, distance: 1000, pitch: 0.7, bearing: 0 };
    const moved = shifted(north, 200, 900);
    // Facing north, the screen's right is east: the camera moves east, the place shows west of the middle.
    assert.ok(moved.x > 0 && Math.abs(moved.y) < 1e-9);
    const east = shifted({ ...north, bearing: Math.PI / 2 }, 200, 900);
    assert.ok(east.y < 0 && Math.abs(east.x) < 1e-6);
    assert.deepEqual(shifted(north, 0, 900), north);
  });

  it("frames the whole tunnel with every layer on, and names crossings short", () => {
    const steps = [{ id: "bore", mapFocus: { center: [-79.34, 43.75], distanceM: 6500, bearing: 10, pitch: 0.6, layers: ["construction-a-bores"] } }];
    const all = overview({ steps, layers: { sites: "construction-a-sites", bores: "construction-a-bores" } } as never);
    assert.deepEqual(all?.layers, ["construction-a-sites", "construction-a-bores"]);
    assert.ok((all?.distanceM ?? 0) > 6500);
    assert.deepEqual(["Highway 401", "Don River East Branch", "Bala Subdivision (GO Transit)"].map(shortName), ["Hwy 401", "East Don", "Bala rail line"]);
  });

  it("shows the bores only once they are dug, and the machine at the start, boring and at the end", () => {
    assert.deepEqual(PHASES.map((p) => stage(p).bores), [false, false, false, true, true, true, true]);
    assert.deepEqual(PHASES.map((p) => stage(p).boxes), [false, false, true, true, true, true, true]);
    assert.equal(stage("launch").machine, "start");
    assert.equal(stage("bore").boring, true);
    assert.equal(stage("breakthrough").machine, "end");
  });

  it("draws the long-section with the ground above the bores, deepest under the river", () => {
    const d = drawing(scenario);
    assert.ok(d);
    assert.equal(d.holes.length, 1);
    assert.equal(d.boxes.length, 2);
    // Down the page is deeper: the river's crossing sits lower than the ends.
    const [start, mid] = [d.axisPts[0] as [number, number], d.axisPts[Math.floor(d.axisPts.length / 2)] as [number, number]];
    assert.ok(mid[1] > start[1]);
    assert.ok((d.holes[0]?.y1 ?? 0) > (d.holes[0]?.y0 ?? 0));
    assert.ok(d.exaggeration > 1);
    assert.equal(drawing({ ...scenario, profile: [] }), null);
  });
});
