import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { crc32, deflateRawSync, gunzipSync } from "node:zlib";
import type { ScheduledTrip } from "./reliability.ts";
import { FILE, gtfsZip, latestSchedule, mergeSchedules, openSchedule, readSchedule, readTimetable, refreshSchedule, sourcePath, writeSchedule, type Schedule } from "./schedule.ts";
import { zipEntry } from "./zip.ts";

// A zip of these files, deflated or stored, as the TTC's tools write them.
function zipOf(files: Record<string, string>, deflate = true): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const body = deflate ? deflateRawSync(data) : data;
    const nameBytes = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(deflate ? 8 : 0, 10);
    entry.writeUInt32LE(crc32(data), 16);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    parts.push(local, nameBytes, body);
    directory.push(entry, nameBytes);
    offset += 30 + nameBytes.length + body.length;
  }
  const listing = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(listing.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, listing, end]);
}

// The next timetable, from December 20: a weekday 52F trip whose stop times come out
// of order, and a Sunday 11B trip after midnight.
const NEXT = {
  "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n1,0,0,0,0,0,0,1,20261220,20270102\n3,1,1,1,1,1,0,0,20261220,20270102\n",
  "trips.txt": 'trip_id,route_id,service_id,trip_headsign\nn1,52,3,"East - 52F Lawrence West towards Sunnybrook, via Bayview"\nn2,11,1,"South - 11B Bayview towards Davisville"\n',
  "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,stop_sequence\nn1,08:05:00,08:05:00,s2,2\nn1,08:00:00,08:00:00,s1,1\nn2,25:10:00,25:10:00,s9,1\n",
};

const trip = (pattern: string, departure: number, dates: Partial<ScheduledTrip> = {}): ScheduledTrip => ({
  route: pattern.replace(/\D+$/, ""),
  pattern,
  firstSequence: 1,
  departure,
  days: 1,
  ...dates,
});

const folder = () => mkdtempSync(join(tmpdir(), "schedule-"));

describe("zipEntry", () => {
  it("reads deflated and stored files, and names a missing one", async () => {
    const dir = folder();
    for (const deflate of [true, false]) {
      writeFileSync(join(dir, "feed.zip"), zipOf({ "a.txt": "first", "b.txt": "second,file\n".repeat(1000) }, deflate));
      const chunks: Buffer[] = [];
      for await (const chunk of await zipEntry(join(dir, "feed.zip"), "b.txt")) chunks.push(chunk as Buffer);
      assert.equal(Buffer.concat(chunks).toString(), "second,file\n".repeat(1000));
    }
    await assert.rejects(zipEntry(join(dir, "feed.zip"), "c.txt"), /has no c.txt/);
  });
});

describe("readTimetable", () => {
  it("takes each trip's first stop, its pattern from the headsign and its timetable's dates", async () => {
    const dir = folder();
    writeFileSync(join(dir, "next.zip"), zipOf(NEXT));
    const { trips, source } = await readTimetable(gtfsZip(join(dir, "next.zip")));
    assert.deepEqual(source, { from: "2026-12-20", until: "2027-01-02" });
    assert.deepEqual(Object.fromEntries(trips), {
      n1: { route: "52", pattern: "52F", firstSequence: 1, departure: 8 * 3600, days: 1, from: "2026-12-20", until: "2027-01-02" },
      n2: { route: "11", pattern: "11B", firstSequence: 1, departure: 25 * 3600 + 600, days: 4, from: "2026-12-20", until: "2027-01-02" },
    });
  });
});

describe("mergeSchedules", () => {
  it("ends the older timetable the day before the newer starts, and keeps its trips for past days", () => {
    const previous: Schedule = {
      trips: new Map([
        ["old", trip("52F", 8 * 3600, { from: "2026-11-01", until: "2026-12-19" })],
        ["undated", trip("11B", 9 * 3600)],
        ["later", trip("52F", 10 * 3600, { from: "2026-12-27", until: "2027-01-02" })],
        ["same", trip("52F", 11 * 3600, { from: "2026-11-01", until: "2027-01-02" })],
      ]),
      source: { from: "2026-11-01", until: "2027-01-02" },
    };
    const fresh: Schedule = { trips: new Map([["same", trip("52F", 11 * 3600 + 60, { from: "2026-12-20", until: "2027-01-02" })]]), source: { from: "2026-12-20", until: "2027-01-02" } };
    const merged = mergeSchedules(previous, fresh);
    assert.equal(merged.source, fresh.source);
    assert.deepEqual([...merged.trips.keys()].sort(), ["old", "same", "undated"]);
    assert.equal(merged.trips.get("old")?.until, "2026-12-19");
    assert.equal(merged.trips.get("undated")?.until, "2026-12-19");
    assert.equal(merged.trips.get("same")?.departure, 11 * 3600 + 60);
  });
});

describe("schedule files", () => {
  const next: Schedule = { trips: new Map([["n1", trip("52F", 8 * 3600, { from: "2026-12-20", until: "2027-01-02" })]]), source: { from: "2026-12-20", until: "2027-01-02" } };

  it("writes six fields for the bundled copy, whose trips take their source's dates", () => {
    const path = join(folder(), FILE);
    writeSchedule(path, { trips: new Map([["n1", trip("52F", 8 * 3600)]]), source: next.source }, { dates: false });
    assert.deepEqual(JSON.parse(gunzipSync(readFileSync(path)).toString()), [["n1", "52", "52F", 1, 8 * 3600, 1]]);
    assert.deepEqual(readSchedule(path), next);
    writeSchedule(path, next);
    assert.deepEqual(JSON.parse(gunzipSync(readFileSync(path)).toString()), [["n1", "52", "52F", 1, 8 * 3600, 1, "2026-12-20", "2027-01-02"]]);
    assert.deepEqual(readdirSync(join(path, "..")).sort(), ["departures.json.gz", "departures.source.json"]);
  });

  it("starts from the data directory's schedule, unless the bundled one holds a newer timetable", () => {
    const bundled = join(folder(), FILE);
    const data = folder();
    writeSchedule(bundled, { trips: new Map([["b", trip("52F", 0)]]), source: { from: "2026-11-01", until: "2026-12-19" } }, { dates: false });
    assert.deepEqual([...openSchedule(data, bundled).trips.keys()], ["b"]);
    writeSchedule(join(data, FILE), next);
    assert.deepEqual([...openSchedule(data, bundled).trips.keys()], ["n1"]);
    writeSchedule(bundled, { trips: new Map([["c", trip("52F", 0)]]), source: { from: "2027-01-03", until: "2027-02-06" } }, { dates: false });
    const merged = openSchedule(data, bundled);
    assert.deepEqual([...merged.trips.keys()], ["n1", "c"]);
    assert.equal(merged.trips.get("n1")?.until, "2027-01-02");
  });

  it("reads the schedule again when the collector writes a new one", () => {
    const bundled = join(folder(), FILE);
    const data = folder();
    writeSchedule(bundled, { trips: new Map([["b", trip("52F", 0)]]), source: { from: "2026-11-01", until: "2026-12-19" } }, { dates: false });
    const latest = latestSchedule(data, bundled);
    assert.equal(latest(), latest());
    assert.deepEqual([...latest().trips.keys()], ["b"]);
    writeSchedule(join(data, FILE), next);
    assert.deepEqual([...latest().trips.keys()], ["n1"]);
  });
});

describe("refreshSchedule", () => {
  const ZIP_URL = "https://example.test/surfacegtfs.zip";
  const current: Schedule = {
    trips: new Map([["old", trip("52F", 8 * 3600, { from: "2026-11-01", until: "2026-12-19" })]]),
    source: { from: "2026-11-01", until: "2026-12-19", url: ZIP_URL, etag: '"v1"', lastModified: "Tue, 03 Nov 2026 20:19:15 GMT", sha256: "old" },
  };

  // The dataset's listing and its zip, with the labels a server gives them.
  function server(zip: Buffer, etag: string, lastModified: string) {
    const calls: string[] = [];
    const get = (async (url: string | URL | Request, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push(`${method} ${String(url)}`);
      if (String(url).includes("package_show")) return Response.json({ result: { resources: [{ format: "ZIP", url: ZIP_URL }] } });
      return new Response(method === "HEAD" ? null : new Uint8Array(zip), { headers: { etag, "last-modified": lastModified } });
    }) as typeof fetch;
    return { get, calls };
  }

  it("downloads nothing while the zip's labels are the same", async () => {
    const data = folder();
    const { get, calls } = server(zipOf(NEXT), '"v1"', "Tue, 03 Nov 2026 20:19:15 GMT");
    assert.equal(await refreshSchedule(current, data, { fetch: get }), undefined);
    assert.deepEqual(calls.map((c) => c.split(" ")[0]), ["GET", "HEAD"]);
    assert.equal(existsSync(join(data, FILE)), false);
  });

  it("builds a new timetable, merges it and writes it beside the measurements", async () => {
    const data = folder();
    const { get } = server(zipOf(NEXT), '"v2"', "Tue, 15 Dec 2026 20:00:00 GMT");
    const now = () => new Date("2026-12-15T21:00:00Z");
    const schedule = await refreshSchedule(current, data, { fetch: get, now });
    assert.deepEqual([...(schedule?.trips.keys() ?? [])], ["old", "n1", "n2"]);
    assert.equal(schedule?.source?.from, "2026-12-20");
    assert.equal(schedule?.source?.etag, '"v2"');
    assert.equal(schedule?.source?.refreshedAt, "2026-12-15T21:00:00.000Z");
    assert.deepEqual(readSchedule(join(data, FILE)), schedule);
    assert.deepEqual(JSON.parse(readFileSync(sourcePath(join(data, FILE)), "utf8")), schedule?.source);
    assert.deepEqual(readdirSync(data).sort(), ["departures.json.gz", "departures.source.json"]);
  });

  it("keeps the same timetable under new labels, so the next check needn't download it", async () => {
    const data = folder();
    const zip = zipOf(NEXT);
    const same = { ...current, source: { ...(current.source as NonNullable<Schedule["source"]>), sha256: createHash("sha256").update(zip).digest("hex") } };
    const { get } = server(zip, '"v3"', "Wed, 04 Nov 2026 10:00:00 GMT");
    const schedule = await refreshSchedule(same, data, { fetch: get });
    assert.equal(schedule?.trips, same.trips);
    assert.equal(schedule?.source?.etag, '"v3"');
    assert.equal(schedule?.source?.refreshedAt, undefined);
  });
});
