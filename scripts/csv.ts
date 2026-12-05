// Streams rows of a GTFS file in a folder. The parser lives with the service, which
// reads the TTC's timetable as it changes.
import { createReadStream } from "node:fs";
import { join } from "node:path";
import { csvRows } from "../services/api/src/csv.ts";

export { parseCsvLine } from "../services/api/src/csv.ts";

export function rows(directory: string, file: string): AsyncGenerator<Record<string, string>> {
  return csvRows(createReadStream(join(directory, file)));
}
