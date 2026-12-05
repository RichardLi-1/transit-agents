// Reads the public live vehicle feed. It runs as its own process, so restarting
// the API never leaves a gap in a trial's record. It writes three things:
//
//   departures    measured departures, for on-time results
//   vehicles_now  the latest positions, for the display
//   matching      how many of the trial's live trips the schedule knows, each poll
//   archive       raw positions for watched routes, one file a day, for research
//
// Measurements are kept apart from the log: they are observations of the world,
// not decisions.
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import GtfsRealtime from "gtfs-realtime-bindings";
import { DepartureTracker, localClock, scheduledCount, summarize, type ScheduledTrip } from "./reliability.ts";
import type { Schedule } from "./schedule.ts";

const { transit_realtime: realtime } = GtfsRealtime;

const FEED_URL = "https://bustime.ttc.ca/gtfsrt/vehicles";
const POLL_MS = 30_000;

export type LiveVehicle = { id: string; route: string; pattern: string; lat: number; lon: number; at: number };

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS departures (
    trip TEXT NOT NULL,
    date TEXT NOT NULL,
    route TEXT NOT NULL,
    pattern TEXT NOT NULL,
    scheduled INTEGER NOT NULL,
    actual INTEGER NOT NULL,
    deviation INTEGER NOT NULL,
    PRIMARY KEY (trip, date)
  );
  CREATE INDEX IF NOT EXISTS departures_pattern ON departures (pattern, date);
  CREATE TABLE IF NOT EXISTS vehicles_now (
    id TEXT PRIMARY KEY,
    route TEXT NOT NULL,
    pattern TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS polls (at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS matching (at INTEGER NOT NULL, vehicles INTEGER NOT NULL, unmatched INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS matching_at ON matching (at);
`;

export function openMeasurements(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec(SCHEMA);
  return db;
}

// Runs work in one transaction. SQLite rolls back on its own after some errors,
// such as a full disk, and a second ROLLBACK would hide the real error behind
// "cannot rollback - no transaction is active".
export function inTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

// Half an hour, so a few buses on odd trips, or a hiccup in the feed, don't raise it.
const UNMATCHED_SECONDS = 30 * 60;

// Watches how many live trips the schedule knows. When most are unknown for half an
// hour, the TTC has almost surely started a timetable the collector hasn't got, and
// departures aren't being recorded.
export class MatchWatch {
  // When most trips stopped matching, if they have.
  since: number | undefined;
  private raised = false;

  // "raise" once, when most have been unknown for half an hour, and "clear" when
  // most match again. A poll with no vehicles on the routes says nothing.
  observe(at: number, vehicles: number, unmatched: number): "raise" | "clear" | undefined {
    if (!vehicles) return undefined;
    if (unmatched * 2 <= vehicles) {
      const raised = this.raised;
      this.since = undefined;
      this.raised = false;
      return raised ? "clear" : undefined;
    }
    this.since ??= at;
    if (this.raised || at - this.since < UNMATCHED_SECONDS) return undefined;
    this.raised = true;
    return "raise";
  }
}

export class Collector {
  private readonly db: DatabaseSync;
  private schedule: Map<string, ScheduledTrip>;
  private readonly tracker: DepartureTracker;
  private readonly fetchFeed: () => Promise<Uint8Array>;
  private readonly archive: { dir: string; routes: Set<string> } | undefined;
  private readonly watch: Set<string>;
  private readonly matching = new MatchWatch();
  private readonly alert: (message: string) => void;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    db: DatabaseSync,
    schedule: Map<string, ScheduledTrip>,
    options: {
      fetchFeed?: () => Promise<Uint8Array>;
      archive?: { dir: string; routes: string[] };
      // Routes whose live trips should all be in the schedule, such as a trial's.
      watch?: string[];
      // Where to send a warning when most of their trips aren't, besides the log.
      alert?: (message: string) => void;
    } = {},
  ) {
    this.db = db;
    this.schedule = schedule;
    this.tracker = new DepartureTracker((trip) => this.schedule.get(trip));
    this.archive = options.archive && { dir: options.archive.dir, routes: new Set(options.archive.routes) };
    this.watch = new Set(options.watch);
    this.alert = options.alert ?? (() => {});
    if (this.archive) mkdirSync(this.archive.dir, { recursive: true });
    this.fetchFeed =
      options.fetchFeed ??
      (async () => {
        const response = await fetch(FEED_URL, { signal: AbortSignal.timeout(20_000) });
        if (!response.ok) throw new Error(`Feed returned ${response.status}`);
        return new Uint8Array(await response.arrayBuffer());
      });
  }

  // Swaps in a new schedule. The tracker keeps the readings it has, so a bus waiting
  // at its first stop still counts when it leaves.
  useSchedule(schedule: Map<string, ScheduledTrip>) {
    this.schedule = schedule;
  }

  // Whether most of the watched routes' live trips are unknown right now.
  get unmatched(): boolean {
    return this.matching.since !== undefined;
  }

  async poll() {
    const feed = realtime.FeedMessage.decode(await this.fetchFeed());
    const feedAt = Number(feed.header.timestamp ?? 0);
    const insertDeparture = this.db.prepare(
      "INSERT OR IGNORE INTO departures (trip, date, route, pattern, scheduled, actual, deviation) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    const insertVehicle = this.db.prepare("INSERT INTO vehicles_now (id, route, pattern, lat, lon, at) VALUES (?, ?, ?, ?, ?, ?)");
    const archived: string[] = [];
    let watched = 0;
    let unmatched = 0;

    inTransaction(this.db, () => {
      this.db.exec("DELETE FROM vehicles_now");
      for (const entity of feed.entity) {
        const v = entity.vehicle;
        const id = v?.vehicle?.id;
        const trip = v?.trip?.tripId;
        const route = v?.trip?.routeId;
        const position = v?.position;
        if (!v || !id || !trip || !route || !position) continue;
        const at = Number(v.timestamp ?? 0);
        const sequence = v.currentStopSequence ?? 0;
        const d = this.tracker.observe({ vehicle: id, trip, route, sequence, at });
        if (d) insertDeparture.run(d.trip, d.date, d.route, d.pattern, d.scheduled, d.actual, d.deviation);
        if (this.watch.has(route)) {
          watched++;
          if (!this.schedule.has(trip)) unmatched++;
        }
        const pattern = this.schedule.get(trip)?.pattern ?? route;
        insertVehicle.run(id, route, pattern, position.latitude, position.longitude, at);
        if (this.archive?.routes.has(route)) {
          archived.push(
            JSON.stringify({ feed: feedAt, at, vehicle: id, route, trip, stop: v.stopId ?? "", seq: sequence, status: v.currentStatus ?? null, lat: position.latitude, lon: position.longitude }),
          );
        }
      }
      this.db.prepare("INSERT INTO polls (at) VALUES (?)").run(feedAt);
      if (this.watch.size) this.db.prepare("INSERT INTO matching (at, vehicles, unmatched) VALUES (?, ?, ?)").run(feedAt, watched, unmatched);
    });
    const change = this.matching.observe(feedAt, watched, unmatched);
    if (change === "raise") {
      const message =
        `Trial departures aren't being recorded: for half an hour, most live buses on routes ${[...this.watch].join(" and ")} ` +
        `(${unmatched} of ${watched} just now) have run trips the schedule doesn't know. The TTC has probably started a new timetable. ` +
        "The collector now checks for it every hour; by hand, rebuild the schedule with scripts/build-departures.ts and deploy.";
      console.error(`TRIAL ALERT: ${message}`);
      this.alert(message);
    }
    if (change === "clear") console.log("Live trips match the schedule again.");
    if (this.archive && archived.length) {
      appendFileSync(join(this.archive.dir, `${localClock(feedAt).date}.jsonl`), `${archived.join("\n")}\n`);
    }
  }

  start() {
    const tick = () => {
      this.poll().catch((error) => console.error("Vehicle feed failed:", (error as Error).message));
    };
    tick();
    this.timer = setInterval(tick, POLL_MS);
  }

  stop() {
    clearInterval(this.timer);
  }
}

// The API's read-only view of what the collector recorded.
export class Measurements {
  private readonly db: DatabaseSync;
  private readonly schedule: () => Schedule;

  // The schedule is read through a function, as the collector replaces it when the
  // TTC changes its timetable.
  constructor(db: DatabaseSync, schedule: () => Schedule) {
    this.db = db;
    this.schedule = schedule;
  }

  vehicles(routes: string[]): LiveVehicle[] {
    const all = this.db.prepare("SELECT * FROM vehicles_now").all() as LiveVehicle[];
    return routes.length ? all.filter((v) => routes.includes(v.route)) : all;
  }

  // On-time results by day for patterns such as 52F, or for every route, each
  // with the number of trips the timetable planned.
  reliability(patterns?: string[], now = new Date()) {
    const where = patterns?.length ? `WHERE pattern IN (${patterns.map(() => "?").join(",")})` : "";
    const rows = this.db.prepare(`SELECT date, deviation FROM departures ${where}`).all(...(patterns ?? [])) as {
      date: string;
      deviation: number;
    }[];
    const wanted = patterns?.length ? new Set(patterns) : null;
    const today = localClock(Math.floor(now.getTime() / 1000));
    const firstPoll = (this.db.prepare("SELECT MIN(at) AS at FROM polls").get() as { at: number | null }).at;
    const started = firstPoll ? localClock(firstPoll) : today;
    const trips = [...this.schedule().trips.values()];
    return summarize(rows, (date) => {
      // Count only the part of each day the collector was running.
      const from = date === started.date ? started.seconds : 0;
      const until = date === today.date ? today.seconds : Infinity;
      return scheduledCount(from ? trips.filter((t) => t.departure >= from) : trips, wanted, date, until);
    });
  }

  // Which timetable the schedule holds and when the collector last rebuilt it, and
  // what share of the watched routes' live readings in the last half hour had a trip
  // it knows. Most unknown means departures aren't being recorded.
  status() {
    const source = this.schedule().source;
    const row = this.db
      .prepare("SELECT MAX(at) AS at, SUM(vehicles) AS readings, SUM(unmatched) AS unmatched FROM matching WHERE at > (SELECT MAX(at) FROM matching) - 1800")
      .get() as { at: number | null; readings: number | null; unmatched: number | null };
    return {
      timetable: source ? { from: source.from, until: source.until, refreshedAt: source.refreshedAt ?? null } : null,
      matching:
        row.at && row.readings
          ? { at: new Date(row.at * 1000).toISOString(), readings: row.readings, known: Math.round((1 - (row.unmatched ?? 0) / row.readings) * 1000) / 1000 }
          : null,
    };
  }
}
