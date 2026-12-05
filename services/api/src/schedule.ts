// The timetable the collector checks live departures against: each trip's first
// scheduled departure, from the TTC's BusTime GTFS (the "Surface Routes and Schedules
// for BusTime" dataset), whose trip IDs match the live feed. The main TTC schedule
// feed's IDs do not.
//
// The TTC starts a new timetable every four to six weeks, with new trip IDs, and has
// published it as late as two days after it starts. A schedule fixed at one timetable
// matches no live trip after the change, and the trial would stop recording
// departures without a word. So the collector checks the dataset once a day and, when
// the zip has changed, builds the new timetable, merges it with the one it has and
// writes it next to measurements.db, where the API reads it too.
//
// A schedule is two files. departures.json.gz has each trip as [tripId, route,
// pattern, firstSequence, departure, daysMask, from, until]; departures.source.json
// says which timetable it came from. The copy in assets/, which the gtfs-analyst skill
// reads too, keeps the first six fields, and its source file gives the dates.
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import { gunzipSync, gzipSync } from "node:zlib";
import { csvRows } from "./csv.ts";
import type { ScheduledTrip } from "./reliability.ts";
import { zipEntry } from "./zip.ts";

export const FILE = "departures.json.gz";
export const BUNDLED = join(import.meta.dirname, "../assets", FILE);

// The dataset's listing, which names its zip, and the zip as listed in November 2026,
// for when the listing can't be read. Following the listing keeps the check working
// if the TTC uploads the zip under a new name.
const DATASET = "https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action/package_show?id=surface-routes-and-schedules-for-bustime";
const ZIP = "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/bd4809dd-e289-4de8-bbde-c5c00dafbf4f/resource/28514055-d011-4ed7-8bb0-97961dfe2b66/download/surfacegtfs.zip";

export type ScheduleSource = {
  // The newest timetable's first and last days, as YYYY-MM-DD.
  from: string;
  until: string;
  // The zip it was built from, with what the server said of it, to tell when it changes.
  url?: string;
  etag?: string;
  lastModified?: string;
  sha256?: string;
  // When the collector built it.
  refreshedAt?: string;
};

export type Schedule = { trips: Map<string, ScheduledTrip>; source?: ScheduleSource };

// Rows of one file of a GTFS feed, by its name, such as "trips.txt".
export type GtfsRows = (file: string) => AsyncIterable<Record<string, string>>;

type TripRecord = [string, string, string, number, number, number, (string | null)?, (string | null)?];

const isoDate = (gtfs: string) => `${gtfs.slice(0, 4)}-${gtfs.slice(4, 6)}-${gtfs.slice(6, 8)}`;

export const gtfsZip =
  (path: string): GtfsRows =>
  (file) =>
    (async function* () {
      yield* csvRows(await zipEntry(path, file));
    })();

// Each trip's first scheduled departure, the days it runs and the dates of its
// timetable, from calendar.txt, trips.txt and stop_times.txt.
export async function readTimetable(rows: GtfsRows): Promise<Schedule> {
  // Which days each service runs, as a mask: 1 weekday, 2 Saturday, 4 Sunday.
  const services = new Map<string, { days: number; from: string; until: string }>();
  for await (const c of rows("calendar.txt")) {
    const weekday = ["monday", "tuesday", "wednesday", "thursday", "friday"].some((d) => c[d] === "1") ? 1 : 0;
    services.set(c.service_id as string, {
      days: weekday | (c.saturday === "1" ? 2 : 0) | (c.sunday === "1" ? 4 : 0),
      from: isoDate(c.start_date as string),
      until: isoDate(c.end_date as string),
    });
  }

  const trips = new Map<string, { route: string; pattern: string; service: string }>();
  for await (const t of rows("trips.txt")) {
    // "East - 52F Lawrence West towards ..." gives pattern 52F.
    const pattern = /^\w+ - (\S+)/.exec(t.trip_headsign as string)?.[1] ?? (t.route_id as string);
    trips.set(t.trip_id as string, { route: t.route_id as string, pattern, service: t.service_id as string });
  }

  const first = new Map<string, { sequence: number; departure: number }>();
  for await (const s of rows("stop_times.txt")) {
    const id = s.trip_id as string;
    if (!trips.has(id)) continue;
    const sequence = Number(s.stop_sequence);
    const known = first.get(id);
    if (known && known.sequence <= sequence) continue;
    const [h = 0, m = 0, sec = 0] = (s.departure_time as string).split(":").map(Number);
    first.set(id, { sequence, departure: h * 3600 + m * 60 + sec });
  }

  const schedule = new Map<string, ScheduledTrip>();
  for (const [id, { sequence, departure }] of first) {
    const trip = trips.get(id) as { route: string; pattern: string; service: string };
    const service = services.get(trip.service);
    schedule.set(id, { route: trip.route, pattern: trip.pattern, firstSequence: sequence, departure, days: service?.days ?? 0, from: service?.from, until: service?.until });
  }
  const dates = [...services.values()];
  const source = dates.length
    ? { from: dates.map((d) => d.from).reduce((a, b) => (a < b ? a : b)), until: dates.map((d) => d.until).reduce((a, b) => (a > b ? a : b)) }
    : undefined;
  return { trips: schedule, source };
}

export const sourcePath = (path: string) => path.replace(/\.json\.gz$/, ".source.json");

function readSource(path: string): ScheduleSource | undefined {
  const file = sourcePath(path);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as ScheduleSource) : undefined;
}

export function readSchedule(path: string): Schedule {
  const source = readSource(path);
  const records = JSON.parse(gunzipSync(readFileSync(path)).toString()) as TripRecord[];
  // Each date kept once, not once a trip, which saves a third of the memory.
  const seen = new Map<string, string>();
  const date = (d: string | null | undefined) => (d ? (seen.get(d) ?? (seen.set(d, d), d)) : undefined);
  const trips = new Map<string, ScheduledTrip>();
  for (const [id, route, pattern, firstSequence, departure, days, ...dates] of records) {
    // Six fields, as in assets/: the trips take their source's dates.
    const [from, until] = dates.length ? dates : [source?.from, source?.until];
    trips.set(id, { route, pattern, firstSequence, departure, days, from: date(from), until: date(until) });
  }
  return { trips, source };
}

// Writes to a new file, then renames it over the old, so a reader never sees half a
// schedule, even if the machine stops halfway.
function writeAtomically(path: string, data: string | Buffer) {
  writeFileSync(`${path}.tmp`, data);
  renameSync(`${path}.tmp`, path);
}

// Writes the trips, then their source, which the API watches for changes. Without
// dates, it writes the six fields the gtfs-analyst skill reads.
export function writeSchedule(path: string, schedule: Schedule, { dates = true } = {}) {
  const records = [...schedule.trips].map(([id, t]): TripRecord =>
    dates ? [id, t.route, t.pattern, t.firstSequence, t.departure, t.days, t.from ?? null, t.until ?? null] : [id, t.route, t.pattern, t.firstSequence, t.departure, t.days],
  );
  writeAtomically(path, gzipSync(JSON.stringify(records), { level: 9 }));
  if (schedule.source) writeAtomically(sourcePath(path), `${JSON.stringify(schedule.source, null, 2)}\n`);
}

const dayBefore = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

// A newer timetable replaces the older one from its first day. The older trips stay,
// ending the day before: buses may still run them on the change day, and the API
// counts each past day's planned trips from them.
export function mergeSchedules(previous: Schedule, fresh: Schedule): Schedule {
  const cutoff = fresh.source && dayBefore(fresh.source.from);
  const trips = new Map<string, ScheduledTrip>();
  for (const [id, trip] of previous.trips) {
    if (fresh.trips.has(id)) continue;
    const until = cutoff && (!trip.until || trip.until > cutoff) ? cutoff : trip.until;
    // A trip whose timetable the new one replaced before it began never ran.
    if (trip.from && until && until < trip.from) continue;
    trips.set(id, until === trip.until ? trip : { ...trip, until });
  }
  for (const [id, trip] of fresh.trips) trips.set(id, trip);
  return { trips, source: fresh.source };
}

// The schedule to start with: the data directory's, which the collector keeps up to
// date, or the bundled one until there is one. If the bundled one holds a newer
// timetable, as after a deploy with a rebuilt asset, the two merge.
export function openSchedule(dataDir: string, bundled = BUNDLED): Schedule {
  const ours = join(dataDir, FILE);
  if (!existsSync(ours)) return readSchedule(bundled);
  if ((readSource(bundled)?.from ?? "") > (readSource(ours)?.from ?? "")) return mergeSchedules(readSchedule(ours), readSchedule(bundled));
  return readSchedule(ours);
}

// The schedule as the collector last wrote it, read again when its source file
// changes, which it writes last. The API counts planned trips from it.
export function latestSchedule(dataDir: string, bundled = BUNDLED): () => Schedule {
  const watched = sourcePath(join(dataDir, FILE));
  let seen: number | undefined;
  let schedule: Schedule | undefined;
  return () => {
    const changed = statSync(watched, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (!schedule || changed !== seen) {
      schedule = openSchedule(dataDir, bundled);
      seen = changed;
    }
    return schedule;
  };
}

async function zipUrl(get: typeof fetch): Promise<string> {
  try {
    const response = await get(DATASET, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return ZIP;
    const listing = (await response.json()) as { result?: { resources?: { format?: string; url?: string }[] } };
    return listing.result?.resources?.find((r) => r.format?.toUpperCase() === "ZIP" && r.url)?.url ?? ZIP;
  } catch {
    return ZIP;
  }
}

async function download(get: typeof fetch, url: string, path: string): Promise<string> {
  const response = await get(url, { signal: AbortSignal.timeout(10 * 60_000) });
  if (!response.ok || !response.body) throw new Error(`The timetable zip answered ${response.status}`);
  const hash = createHash("sha256");
  await pipeline(
    Readable.fromWeb(response.body as ReadableStream<Uint8Array>),
    async function* (chunks: AsyncIterable<Buffer>) {
      for await (const chunk of chunks) {
        hash.update(chunk);
        yield chunk;
      }
    },
    createWriteStream(path),
  );
  return hash.digest("hex");
}

// Asks whether the TTC has published a new timetable. If the zip has changed since
// the current schedule was built, builds the new one, merges it with the current one,
// writes both files to the data directory and returns the result. Returns undefined
// when nothing changed.
export async function refreshSchedule(
  current: Schedule,
  dataDir: string,
  options: { fetch?: typeof fetch; now?: () => Date } = {},
): Promise<Schedule | undefined> {
  const get = options.fetch ?? fetch;
  const url = await zipUrl(get);
  const head = await get(url, { method: "HEAD", signal: AbortSignal.timeout(30_000) });
  if (!head.ok) throw new Error(`The timetable zip answered ${head.status}`);
  const etag = head.headers.get("etag") ?? undefined;
  const lastModified = head.headers.get("last-modified") ?? undefined;
  const known = current.source;
  // Either label matching is enough: a new upload changes both.
  if (known?.url === url && ((etag && known.etag === etag) || (lastModified && known.lastModified === lastModified))) return undefined;

  const zip = join(dataDir, "departures.zip.tmp");
  try {
    const sha256 = await download(get, url, zip);
    const refreshedAt = (options.now ?? (() => new Date()))().toISOString();
    let schedule: Schedule;
    if (known && sha256 === known.sha256) {
      // The same zip, newly labelled: keep the label, so the next check needn't
      // download it again.
      schedule = { trips: current.trips, source: { ...known, url, etag, lastModified } };
    } else {
      const fresh = await readTimetable(gtfsZip(zip));
      if (!fresh.trips.size || !fresh.source) throw new Error("The new timetable has no trips or no calendar");
      schedule = mergeSchedules(current, { trips: fresh.trips, source: { ...fresh.source, url, etag, lastModified, sha256, refreshedAt } });
    }
    writeSchedule(join(dataDir, FILE), schedule);
    return schedule;
  } finally {
    rmSync(zip, { force: true });
  }
}
