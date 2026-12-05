// Builds the bundled schedule, each trip's first scheduled departure, from the BusTime
// GTFS, whose trip IDs match the live feed. The main TTC schedule feed's IDs do not.
// The collector builds the same from the same dataset when the TTC publishes a new
// timetable (services/api/src/schedule.ts); this one is what a new deploy starts with.
//
// It writes six fields a trip, which the gtfs-analyst skill reads, and the timetable's
// dates beside them in departures.source.json.
//
// Usage: node scripts/build-departures.ts <surfacegtfs.zip or its unzipped folder>
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { BUNDLED, gtfsZip, readTimetable, writeSchedule } from "../services/api/src/schedule.ts";
import { rows } from "./csv.ts";

const GTFS = process.argv[2];
if (!GTFS) throw new Error("Usage: build-departures.ts <surfacegtfs.zip or its unzipped folder>");
const zipped = GTFS.endsWith(".zip");
const schedule = await readTimetable(zipped ? gtfsZip(GTFS) : (file) => rows(GTFS, file));
if (!schedule.source) throw new Error(`${GTFS} has no calendar.txt dates`);
// A zip's hash lets the collector see it already has this timetable.
if (zipped) schedule.source.sha256 = createHash("sha256").update(readFileSync(GTFS)).digest("hex");
writeSchedule(BUNDLED, schedule, { dates: false });
console.log("trips", schedule.trips.size, "from", schedule.source.from, "until", schedule.source.until);
