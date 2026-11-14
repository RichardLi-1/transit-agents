// The construction scout's tool, for the construction-scout skill: an illustrative
// scenario for tunnelling the Ontario Line's Don Mills extension along the study's
// alignment option A (construction/scenario.ts), saved on the study as map layers,
// with its main numbers recorded as figures citing the dataset each comes from, as
// the other GIS tools do. The display reads the same scenario, with its steps and
// long-section, from GET /v1/studies/:id/construction.
//
// Ported from municipal-agents' construction scout. It is a scenario, never a plan.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { type Part, PARTS } from "./construction/steps.ts";
import { buildScenario, LABEL, optionA, type Scenario, summaryText } from "./construction/scenario.ts";
import type { SkillRoute } from "./gis-skills.ts";
import type { Service } from "./service.ts";

export const ConstructionRequest = z.object({
  // The alignment option to tunnel. Only A, the study's own along Don Mills Road, has the data.
  option: z.enum(["A"]).default("A"),
});

export const layerIdOf = (letter: string, part: Part) => `construction-${letter.toLowerCase()}-${part}`;

// The renders for each step, made once by scripts/render-construction.ts and kept with
// the display, which serves them at /construction/<file>.
const RENDERS = join(import.meta.dirname, "../../../apps/display/public/construction/renders.json");
type Renders = Record<string, { file: string; prompt: string; model: string }>;
function renders(): Renders {
  try {
    return existsSync(RENDERS) ? (JSON.parse(readFileSync(RENDERS, "utf8")) as Renders) : {};
  } catch {
    return {};
  }
}

export const HOW_TO_CITE =
  "This is an illustrative scenario computed by code from open data, never a plan: say so first, in plain words. " +
  "Its numbers are scenario figures resting on stated rules and assumptions: give them as estimates, and cite them as (dataset id, layer id), never with a page. " +
  "Only words quoted from a source, such as the Ontario Line's business case or EIAR or the City's Noise By-law, cite a page: read the page with read_page before quoting it. " +
  "The scout ranks candidate sites; it never chooses one, and neither do you.";

function scenarioFor(service: Service, studyId: string): Scenario {
  const study = service.viewStudy(studyId);
  return service.gisCall(() => buildScenario(service.gis, optionA(service.gis, study)));
}

// Saves the scenario's seven layers on the study and records its main numbers as figures.
export function constructionScout(service: Service, actor: string, studyId: string, input: z.output<typeof ConstructionRequest>) {
  const scenario = scenarioFor(service, studyId);
  const saved = PARTS.map((part) => {
    const made = scenario.layers[part];
    const result = service.saveLayer(
      actor,
      studyId,
      made,
      {
        id: layerIdOf(input.option, part),
        title: made.title,
        color: made.color,
        operation: { name: "construction_scout", params: { option: input.option, part } },
      },
      scenario.record[part],
    );
    return { part, layer: result.layer, ...(result.totals ? { totals: result.totals } : {}) };
  });
  return {
    label: LABEL,
    title: scenario.title,
    summary: summaryText(scenario),
    layers: saved.map(({ part, layer, totals }) => ({ part, id: layer.id, title: layer.title, featureCount: layer.featureCount, dataset: layer.dataset?.id, ...(totals ? { totals } : {}) })),
    proposed: scenario.proposed,
    howToCite: HOW_TO_CITE,
  };
}

// The scenario as the display's steps panel and long-section show it: no geometry
// beyond the camera for each step, which names the layers it shows.
export function constructionView(service: Service, studyId: string) {
  const s = scenarioFor(service, studyId);
  const made = renders();
  return {
    label: s.label,
    title: s.title,
    basis: s.basis,
    option: s.option,
    lengthM: s.lengthM,
    section: { fromM: s.section.fromM, toM: s.section.toM },
    weights: s.weights,
    sites: s.sites,
    proposed: s.proposed,
    candidates: s.candidates,
    crossings: s.crossings,
    profile: s.layout.profile,
    shafts: s.layout.shafts.map(({ id, chainageM, depthM, lengthM, widthM }) => ({ id, chainageM, depthM, lengthM, widthM })),
    boreholes: s.layout.boreholes.map(({ id, chainageM, depthM }) => ({ id, chainageM, depthM })),
    crossPassages: s.layout.crossPassages.map(({ id, chainageM }) => ({ id, chainageM })),
    bores: s.layout.bores,
    boredM: s.layout.boredM,
    cover: s.layout.cover,
    spoil: s.spoil,
    trucks: s.trucks,
    steps: s.steps.map(({ mapFocus, ...step }) => {
      const render = made[step.id];
      return {
        ...step,
        mapFocus: { ...mapFocus, layers: mapFocus.parts.map((part) => layerIdOf(s.option, part)) },
        ...(render ? { render: { url: `/construction/${render.file}`, prompt: render.prompt, model: render.model } } : {}),
      };
    }),
    layers: Object.fromEntries(PARTS.map((part) => [part, layerIdOf(s.option, part)])),
    limits: s.limits,
    references: s.references,
  };
}

export const CONSTRUCTION_ROUTES: SkillRoute[] = [
  {
    path: "/v1/studies/:id/gis/construction-scout",
    tool: "construction_scout",
    summary:
      "An illustrative scenario for tunnelling the study's alignment option A: candidate work sites scored by stated weights, the twin bores, the launch portal and reception shaft, boreholes, cross-passages, truck routes and the homes and schools near the work, saved as layers, with the main numbers recorded as figures",
    description:
      "An illustrative scenario, never a plan, for building the Ontario Line's Don Mills extension as a twin-bore tunnel along the study's alignment option A (Don Mills Road): candidate sites for the launch portal, the reception shaft and laydown yards, each scored out of 100 by stated weights with its reasons and concerns; " +
      "the bores' length, depth and diameter under the rail line, the East Don and Highway 401; geotechnical boreholes (FHWA) and cross-passages (NFPA 130); seven construction steps with durations and what residents would notice; spoil and trucks; the Noise By-law's hours; limits and references. " +
      "Computed from OpenStreetMap, TRCA's Regulated Area, NRCan elevations and the City's green spaces and Heritage Register. Saves seven layers on the study's map and records the main numbers as figures. The same call twice gives the same layers.",
    body: ConstructionRequest,
    run: (service, actor, studyId, body: z.output<typeof ConstructionRequest>) => constructionScout(service, actor, studyId, body),
  },
];
