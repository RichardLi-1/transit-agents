// The construction scout's own data, made small by scripts/build-construction-data.ts
// and committed beside the other GIS datasets, each with its licence and the day it
// was fetched (datasets-construction.json):
//
//   construction-osm.json.gz     OpenStreetMap features within about 1.5 km of the line:
//                                land a work site could use, places it can't, homes,
//                                schools and other places to keep away from, roads,
//                                water, rail and power lines (ODbL)
//   construction-trca.json.gz    TRCA's Regulated Area, clipped to the corridor
//                                (TRCA Open Data Licence v1.0)
//   construction-ground.json.gz  ground levels every 25 m along alignment option A,
//                                from NRCan's Canadian Digital Elevation Model
//                                (Open Government Licence – Canada)
import type { LngLat } from "./geo.ts";

export const OSM = "osm-construction-corridor";
export const TRCA = "trca-regulated-area-corridor";
export const GROUND = "nrcan-cdem-don-mills";
export const OSM_FILE = "construction-osm.json.gz";
export const TRCA_FILE = "construction-trca.json.gz";
export const GROUND_FILE = "construction-ground.json.gz";

// Land a work site could take over for a few years, as OpenStreetMap tags it.
export type Candidate = "parking" | "brownfield" | "industrial" | "commercial" | "retail" | "railway" | "greenfield" | "grass" | "hydro";

// People and places a work site should keep its distance from.
export type ReceptorKind = "school" | "hospital" | "care home" | "homes" | "park" | "place of worship";

export type CorridorOsm = {
  // When Overpass was asked, and how recent its copy of OpenStreetMap was.
  retrieved: string;
  osmBase: string;
  candidates: { id: string; use: Candidate; rings: number[][][]; builtM2: number; hydro?: boolean }[];
  // Where a work site may not go: its centre inside one rules it out.
  excluded: { id: string; kind: string; rings: number[][][] }[];
  // Named only when a public place (a park); never a business, school or owner.
  receptors: { id: string; kind: ReceptorKind; name?: string; point: LngLat; rings?: number[][][] }[];
  // Each house or apartment building's centre.
  homes: LngLat[];
  roads: { id: string; highway: string; name?: string; ref?: string; line: LngLat[] }[];
  water: { id: string; kind: "river" | "stream" | "water"; name?: string; line?: LngLat[]; rings?: number[][][] }[];
  rail: { id: string; name?: string; operator?: string; line: LngLat[] }[];
  power: { id: string; operator?: string; ref?: string; line: LngLat[] }[];
};

export type CorridorTrca = { retrieved: string; updated: string; areas: number[][][][] };

// [lon, lat, metres above sea level], every 25 m along the line it was sampled on:
// alignment option A as the seed traces it, kept too, for a study opened on the
// extension's line without its options.
export type CorridorGround = { retrieved: string; line: [number, number][]; samples: [number, number, number][] };
