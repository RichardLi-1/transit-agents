// Runs the collector on its own, so the trial record survives API restarts. It keeps
// its schedule up to date too: it checks the TTC's timetable at start and once a day.
import { join, resolve } from "node:path";
import { Collector, openMeasurements } from "./collector.ts";
import { openSchedule, refreshSchedule, type Schedule } from "./schedule.ts";

const root = resolve(import.meta.dirname, "../../..");
const dataDir = resolve(process.env.DATA_DIR ?? join(root, "data"));
const routes = (process.env.ARCHIVE_ROUTES ?? "52,11,75,82").split(",").filter(Boolean);
const HOUR = 3_600_000;

const timetable = (s: Schedule) => (s.source ? `the timetable of ${s.source.from} to ${s.source.until}` : "an undated timetable");
let schedule = openSchedule(dataDir);
const collector = new Collector(openMeasurements(join(dataDir, "measurements.db")), schedule.trips, {
  archive: { dir: join(dataDir, "rt"), routes },
});
collector.start();
console.log(`Collecting live vehicles into ${dataDir}, archiving routes ${routes.join(", ")}, against ${timetable(schedule)}`);

let checked = 0;
let checking = false;
async function check() {
  if (checking) return;
  checking = true;
  try {
    const next = await refreshSchedule(schedule, dataDir);
    checked = Date.now();
    if (next && next.trips !== schedule.trips) {
      collector.useSchedule(next.trips);
      console.log(`New schedule: ${timetable(next)}, ${next.trips.size} trips in all.`);
    }
    if (next) schedule = next;
  } catch (error) {
    // It tries again within the hour.
    console.error("Timetable check failed:", (error as Error).message);
  } finally {
    checking = false;
  }
}
void check();
const checks = setInterval(() => {
  if (Date.now() - checked >= 24 * HOUR) void check();
}, HOUR);

const stop = () => {
  clearInterval(checks);
  collector.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
