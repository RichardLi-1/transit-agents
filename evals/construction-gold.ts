// The gold answers of the construction-scout cases that ask for a number, worked out
// with the service's own construction scout on the committed data, for a study opened
// on the Don Mills extension's line as an eval's is. Each case's value in cases.jsonl
// must equal what its steps give here: construction-gold.test.ts checks it.
//
// Usage: node evals/construction-gold.ts   prints each case's value
import { NewStudy } from "@transit-agents/contracts";
import { constructionScout } from "../services/api/src/gis-construction.ts";
import { Service } from "../services/api/src/service.ts";

type Totals = Record<string, { value: number }>;

export const GOLD: Record<string, (layers: Record<string, Totals>) => number> = {
  // Each bore's length between the launch portal and the reception shaft, metres.
  "build-002": (l) => l.bores?.boredLength?.value as number,
  "build-003": (l) => l.boreholes?.boreholes?.value as number,
  "build-004": (l) => l["cross-passages"]?.crossPassages?.value as number,
  "build-005": (l) => l.trucks?.trucksPerDay?.value as number,
};

export function gold(): Record<string, number> {
  const service = new Service(":memory:");
  service.openStudy("agent:gold", NewStudy.parse({ id: "gold", title: "Gold", line: "ontario-line-don-mills" }));
  const made = constructionScout(service, "agent:gold", "gold", { option: "A" });
  const layers = Object.fromEntries(made.layers.map((layer) => [layer.part, (layer.totals ?? {}) as Totals]));
  return Object.fromEntries(Object.entries(GOLD).map(([id, steps]) => [id, steps(layers)]));
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(gold());
