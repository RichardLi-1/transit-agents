// What the display says about studies as a set: which are samples, which are the
// viewer's own, a study's state in a word, and the id a new study is opened under.
import type { StudyView } from "@transit-agents/contracts";
import { REPLAY } from "./store.ts";

// The scripted replay opened the sample studies. Everything else is someone's own.
export const isSample = (study: Pick<StudyView, "openedBy">) => study.openedBy === REPLAY;

// The studies that aren't samples, newest first.
export function ownStudies<T extends Pick<StudyView, "openedBy" | "openedAt">>(studies: T[]): T[] {
  return studies.filter((study) => !isSample(study)).sort((a, b) => (b.openedAt ?? "").localeCompare(a.openedAt ?? ""));
}

const OUTCOME = { adopt: "Adopted", reject: "Not adopted", defer: "Deferred", amend: "Amended" } as const;

// A study's state in a word, for its row in a list.
export function stateOf(study: Pick<StudyView, "decision" | "findings" | "checks">): string {
  if (study.decision) return OUTCOME[study.decision.outcome];
  if (study.findings.some((f) => f.tone === "unrated") || study.checks.some((c) => c.status === "unverified")) return "Awaiting a planner";
  return "Open";
}

// An id the service takes, from the title: lowercase letters, numbers and dashes,
// at most 63 characters. One already taken gets a number after it. `suffix`, when
// given, always goes on the end, so a visitor's id is unlikely to meet one the
// shared record opens later.
export function studyIdFor(title: string, taken: Iterable<string>, suffix?: string): string {
  const base =
    title
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/, "") || "study";
  const ids = new Set(taken);
  const stem = suffix ? `${base}-${suffix}` : base;
  if (!ids.has(stem)) return stem;
  for (let n = 2; ; n++) if (!ids.has(`${stem}-${n}`)) return `${stem}-${n}`;
}

// Four letters and numbers, for a visitor's id.
export const randomSuffix = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => "abcdefghijklmnopqrstuvwxyz0123456789"[byte % 36]).join("");
