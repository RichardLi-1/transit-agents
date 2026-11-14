// The construction sequence for the scenario, in plain words, with the arithmetic for
// spoil and trucks stated as assumptions. Durations are typical ranges, not a schedule.
// Ported from municipal-agents' construction lens (lenses/construction/steps.ts), with
// Toronto's Noise By-law and the Ontario Line's own portals as precedent.
import type { LngLat } from "./geo.ts";

export const SPOIL = {
  // Loose soil takes more room than in the ground: bulking factor (assumption).
  bulking: 1.3,
  // Loose cubic metres one tandem or tri-axle dump truck carries (assumption).
  truckM3: 10,
  // Average advance of each machine, metres a working day, in glacial soils (assumption).
  advanceMPerDay: 12,
  // Machines boring at once: two, one per bore, launched a few weeks apart (assumption).
  machines: 2,
  // Hours a day trucks leave the site: 7 a.m. to 7 p.m., the Noise By-law's weekday construction hours.
  haulHours: 12,
} as const;

// Volume dug out of one bore, cubic metres in the ground.
export const boreVolumeM3 = (lengthM: number, diameterM: number) => Math.PI * (diameterM / 2) ** 2 * lengthM;

export function spoilPlan(boredLengthM: number, diameterM: number, s = SPOIL) {
  const perBore = boreVolumeM3(boredLengthM, diameterM);
  const inSitu = perBore * 2;
  const loose = inSitu * s.bulking;
  const perDay = (Math.PI * (diameterM / 2) ** 2 * s.advanceMPerDay * s.machines * s.bulking) / s.truckM3;
  const boringDays = boredLengthM / s.advanceMPerDay;
  return {
    perBoreM3: Math.round(perBore),
    inSituM3: Math.round(inSitu),
    looseM3: Math.round(loose),
    truckloads: Math.round(loose / s.truckM3),
    trucksPerDay: Math.round(perDay),
    trucksPerHour: +(perDay / s.haulHours).toFixed(1),
    boringDays: Math.round(boringDays),
    // About 21 working days a month.
    boringMonths: Math.round(boringDays / 21),
  };
}

export const EIAR = "ontario-line-eiar-2022";
export const NOISE_BYLAW = "toronto-municipal-code-591";

// Toronto's construction-noise rule, checked against the Municipal Code on 2026-11-14,
// and who it doesn't bind.
export const NOISE = {
  rule: "Toronto's Noise By-law bans clearly audible construction noise from 7 p.m. to 7 a.m. (to 9 a.m. on Saturdays) and all day on Sundays and statutory holidays",
  source: `City of Toronto Municipal Code, Chapter 591, Noise, § 591-2.3 (${NOISE_BYLAW} p. 6): "From 7 p.m. to 7 a.m. the next day, except until 9 a.m. on Saturdays; and/or" "All day on Sundays and statutory holidays."`,
  exemption:
    `The chapter makes government work lawful (§ 591-3.1 D, ${NOISE_BYLAW} p. 10), and counts as government work construction "conducted by the City, the Province of Ontario, the Government of Canada and any of its agencies or agents" (p. 3). ` +
    `The Ontario Line's EIAR records "Confirmation that Metrolinx is exempt from City of Toronto noise by-laws but will sequence construction activities and implement mitigation measures to reduce potential impacts caused by construction" (${EIAR} p. 485).`,
  cranes: `An exemption permit for large crane work needs notice to everyone "within a 120 metre radius of the activity at least 7 days prior" (§ 591-3.2 F, ${NOISE_BYLAW} p. 13).`,
} as const;

// The study's layers each step shows, by the end of their ids.
export const PARTS = ["sites", "bores", "shafts", "boreholes", "cross-passages", "trucks", "receptors"] as const;
export type Part = (typeof PARTS)[number];

export type Step = {
  id: "investigate" | "set-up" | "portal" | "launch" | "bore" | "breakthrough" | "restore";
  n: number;
  title: string;
  plain: string;
  duration: string;
  whatResidentsNotice: string;
  // What the Ontario Line itself did, in its EIAR's words, with the page.
  precedent?: string;
  // Where the map goes for the step, and which of the scenario's layers it shows.
  mapFocus: { center: LngLat; distanceM: number; bearing: number; pitch: number; parts: Part[] };
  render?: { url: string; prompt: string; model: string };
};

export type StepContext = {
  launchName: string;
  receptionName: string;
  launch: LngLat;
  reception: LngLat;
  middle: LngLat;
  firstCrossing: LngLat;
  // Direction of the line, degrees from north.
  bearing: number;
  boredLengthM: number;
  diameterM: number;
  launchDepthM: number;
  receptionDepthM: number;
  boreholes: number;
  crossPassages: number;
  coverM: { min: number; max: number };
  depthM: { min: number; max: number };
  crossings: string[];
  // The roads the launch site's trucks would take to a highway, in order.
  truckRoads: string[];
  truckHighway: string;
};

const n0 = (x: number) => Math.round(x).toLocaleString("en-CA");
export const listOf = (items: string[]) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
// A highway as said in a sentence: "Highway 404", but "the Don Valley Parkway".
export const highway = (name: string) => (/^(Highway |the |a |an )/.test(name) ? name : `the ${name}`);
// "the Don River East Branch", "the Bala Subdivision (GO Transit)", "Highway 401".
export const the = (name: string) => (/river|branch|creek|subdivision/i.test(name) && !/^(the|a) /.test(name) ? `the ${name}` : name);

export function buildSteps(c: StepContext): Step[] {
  const sp = spoilPlan(c.boredLengthM, c.diameterM);
  const b = Math.round(c.bearing);
  const side = (deg: number) => (b + deg + 360) % 360;
  const under = listOf(c.crossings.map(the));
  const route = c.truckRoads.length ? `along ${listOf(c.truckRoads)} to ${highway(c.truckHighway)}` : `to ${highway(c.truckHighway)}`;
  const steps: Omit<Step, "n">[] = [
    {
      id: "investigate",
      title: "Drill boreholes to read the ground",
      plain:
        `Crews drill about ${c.boreholes} boreholes: one every 75 m along the line, three at each of the two boxes, and two on each side of ${under || "each crossing"}. ` +
        "Each goes down past the bottom of the future tunnel by at least 1.5 tunnel widths, to learn what the soil, rock and groundwater are like. This decides whether a tunnel here is practical at all, and how deep it must go.",
      duration: "about 3 to 4 months (assumption)",
      whatResidentsNotice: `A drill truck in a coned-off lane of Don Mills Road or on a boulevard for one to three days at each spot, in the day. Some engine noise, and short lane closures. ${NOISE.rule}.`,
      mapFocus: { center: c.middle, distanceM: 5200, bearing: side(-20), pitch: 0.55, parts: ["boreholes", "bores"] },
    },
    {
      id: "set-up",
      title: "Fence the work sites and move utilities",
      plain:
        `The launch site, ${c.launchName}, and the reception site, ${c.receptionName}, are fenced with tall hoarding. Site offices, a wheel wash and a power supply go in. ` +
        "Pipes, cables and wires under the boxes are moved out of the way first.",
      duration: "about 4 to 6 months (assumption)",
      whatResidentsNotice: "Tall hoarding around the sites, lost parking, utility crews digging along nearby streets, and lane shifts on Don Mills Road. Work would keep to the Noise By-law's hours unless an exemption applies (below).",
      precedent: `The Ontario Line's EIAR asks for noise barrier hoarding with "a minimum surface density (mass per unit of face area) of 20 kg/m2 (4 lb/ft2) or an acoustic performance of STC 32" (${EIAR} p. 71).`,
      mapFocus: { center: c.launch, distanceM: 1500, bearing: side(-35), pitch: 0.7, parts: ["sites", "shafts", "receptors"] },
    },
    {
      id: "portal",
      title: "Dig the launch portal and the reception shaft",
      plain:
        `The line comes down from the elevated tail track north of Science Centre into a portal, dug open from the surface. A ring of interlocking concrete piles holds back the soil and water, and the ground inside is dug out, about ${c.launchDepthM} m deep at the launch end, with steel braces added on the way down. ` +
        `Pumps lower the groundwater, and the water is treated before it is let go. The smaller reception shaft near Sheppard, about ${c.receptionDepthM} m deep, is built the same way.`,
      duration: "about 6 to 9 months (assumption)",
      whatResidentsNotice: "The loudest stage on site: piling rigs and excavators, dump trucks leaving through the wheel wash, and pumps that run day and night. Vibration is monitored at nearby buildings.",
      precedent: `At the Ontario Line's Gerrard portal, "The Gerrard portal will be excavated using an open cut method" and "The TBM launch site will be located at the Gerrard portal" (${EIAR} p. 152).`,
      mapFocus: { center: c.launch, distanceM: 1100, bearing: side(30), pitch: 0.75, parts: ["shafts", "sites", "receptors"] },
    },
    {
      id: "launch",
      title: "Lower and launch the boring machines",
      plain:
        `Two tunnel boring machines, each about ${c.diameterM} m across and well over 100 m long with their trailing gear, arrive in pieces. Cranes lower the cutterhead and shield into the portal, where they are put together and pushed off a steel frame into the ground. ` +
        "Behind its cutterhead, each machine lines the tunnel with rings of precast concrete segments.",
      duration: "about 2 to 3 months (assumption)",
      whatResidentsNotice: `Oversize loads at night, with a police escort, from ${highway(c.truckHighway)}. One or two heavy crane lifts that may close a lane for a night. ${NOISE.cranes} A gantry crane on site works around the clock once boring starts.`,
      mapFocus: { center: c.launch, distanceM: 900, bearing: side(-70), pitch: 0.8, parts: ["shafts", "bores"] },
    },
    {
      id: "bore",
      title: `Bore ${(c.boredLengthM / 1000).toFixed(1)} km north${under ? ` under ${under}` : ""}`,
      plain:
        `The two machines bore side by side, the top of the tunnel ${Math.round(c.coverM.min)} to ${Math.round(c.coverM.max)} m below the surface${under ? `, deepest under ${under}` : ""}. ` +
        `At about ${SPOIL.advanceMPerDay} m a day each, that is roughly ${sp.boringMonths} months of boring. They dig out about ${n0(sp.inSituM3)} m³ of soil, about ${n0(sp.looseM3)} m³ once loosened: some ${n0(sp.truckloads)} truckloads in all. ` +
        "Settlement is measured at the surface, on the highway and at the buildings above.",
      duration: `about ${sp.boringMonths} to ${sp.boringMonths + 4} months (assumption: ${SPOIL.advanceMPerDay} m a day for each machine)`,
      whatResidentsNotice:
        `About ${Math.round(sp.trucksPerDay / 10) * 10} dump trucks a day (an estimate) leave the launch site while both machines bore, about ${Math.round(sp.trucksPerHour)} an hour over the ${SPOIL.haulHours} hours from 7 a.m. to 7 p.m., ${route}. ` +
        "The boring itself goes on underground day and night and is rarely felt above. Spoil waits on site overnight.",
      precedent: `On the Ontario Line, "Spoils will be conveyed from the tunnel portal and temporarily stored in the staging areas prior to daily removal" (${EIAR} p. 152), and the EIAR recommends "Enclosed conveyors and drives" for moving spoil (${EIAR} p. 71) and that "Heavily-loaded trucks and equipment should be routed away from residential streets and vibration-sensitive sites" (${EIAR} p. 73).`,
      mapFocus: { center: c.middle, distanceM: 6500, bearing: side(-60), pitch: 0.6, parts: ["bores", "shafts", "trucks", "receptors"] },
    },
    {
      id: "breakthrough",
      title: "Break through near Sheppard and link the bores",
      plain:
        `Each machine breaks through the wall of the reception shaft and is lifted out in pieces. Between the two bores, ${c.crossPassages} cross-passages are dug, no more than 244 m apart, so people can walk from one tunnel to the other in an emergency. ` +
        "Near the river the ground around a cross-passage may be frozen or grouted first to keep water out.",
      duration: "about 4 to 6 months (assumption)",
      whatResidentsNotice: "Crane lifts at the reception site near Sheppard to take the machines out. Ground-freezing plant may hum day and night for a few weeks. Little else shows above ground.",
      precedent: `The Ontario Line's own machines come out at a portal: "The TBM will be extracted through the Minton Place portal. Adjacent staging areas will be utilized to facilitate the extraction of the TBM." (${EIAR} p. 156).`,
      mapFocus: { center: c.reception, distanceM: 1300, bearing: side(160), pitch: 0.7, parts: ["shafts", "cross-passages", "bores", "sites"] },
    },
    {
      id: "restore",
      title: "Fit out, then give the land back",
      plain:
        "Track, power, signals, ventilation and fire safety systems go in through the boxes. Each box becomes part of a station, an emergency exit building or a ventilation building. Then the hoarding comes down, and the parking, streets and trees are put back.",
      duration: "about 12 to 18 months for fit-out and restoration (assumption)",
      whatResidentsNotice: "Fewer trucks. Deliveries of rail and equipment. At the end, new paving, planting, and a small exit or vent building where each box was.",
      mapFocus: { center: c.middle, distanceM: 4800, bearing: side(15), pitch: 0.5, parts: ["bores", "shafts", "sites"] },
    },
  ];
  return steps.map((s, i) => ({ ...s, n: i + 1 }));
}
