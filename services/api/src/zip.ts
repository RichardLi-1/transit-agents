// Reads one file out of a zip archive as a stream, so the collector can read the
// TTC's timetable without unzipping its 280 MB of stop times to disk or memory.
// Node has no zip reader, and GTFS zips are plain: each file stored or deflated, and
// none near the 4 GB that would need ZIP64, so this reads only that.
import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import { pipeline, Readable } from "node:stream";
import { createInflateRaw } from "node:zlib";

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;

export async function zipEntry(path: string, name: string): Promise<Readable> {
  const file = await open(path);
  try {
    // The directory's end record is the last 22 bytes, unless a comment of up to
    // 64 KB follows it.
    const { size } = await file.stat();
    const tail = Buffer.alloc(Math.min(size, 22 + 0xffff));
    await file.read(tail, 0, tail.length, size - tail.length);
    let end = tail.length - 22;
    while (end >= 0 && tail.readUInt32LE(end) !== END_OF_DIRECTORY) end--;
    if (end < 0) throw new Error(`${path} isn't a zip file`);
    const entries = tail.readUInt16LE(end + 10);
    const directory = Buffer.alloc(tail.readUInt32LE(end + 12));
    await file.read(directory, 0, directory.length, tail.readUInt32LE(end + 16));

    let at = 0;
    for (let i = 0; i < entries; i++) {
      if (directory.readUInt32LE(at) !== DIRECTORY_ENTRY) throw new Error(`${path} has a damaged directory`);
      const method = directory.readUInt16LE(at + 10);
      const compressed = directory.readUInt32LE(at + 20);
      const nameLength = directory.readUInt16LE(at + 28);
      const entryName = directory.toString("utf8", at + 46, at + 46 + nameLength);
      if (entryName === name) {
        const offset = directory.readUInt32LE(at + 42);
        if (compressed === 0xffffffff || offset === 0xffffffff) throw new Error(`${name} needs ZIP64, which this doesn't read`);
        const header = Buffer.alloc(30);
        await file.read(header, 0, 30, offset);
        if (header.readUInt32LE(0) !== LOCAL_HEADER) throw new Error(`${path} has a damaged entry for ${name}`);
        const start = offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
        if (compressed === 0) return Readable.from([]);
        const raw = createReadStream(path, { start, end: start + compressed - 1 });
        if (method === 0) return raw;
        if (method !== 8) throw new Error(`${name} is compressed with method ${method}, which this doesn't read`);
        // pipeline passes a read error on to the stream the caller reads.
        return pipeline(raw, createInflateRaw(), () => {});
      }
      at += 46 + nameLength + directory.readUInt16LE(at + 30) + directory.readUInt16LE(at + 32);
    }
    throw new Error(`${path} has no ${name}`);
  } finally {
    await file.close();
  }
}
