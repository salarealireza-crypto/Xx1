import type { Faction } from "./sim/banquet";

export type FistFloorId = "surface" | "dome" | "command" | "mid" | "core" | "base";

export interface FistFloorDef {
  id: FistFloorId;
  levelTag: string;
  shortLabel: string;
  title: string;
  summary: string;
  places: string[];
  accentHex: string;
  yIndex: number; // 0 = bottom (Base), 5 = top (Surface)
  radius: number;
  height: number;
}

export const FIST_FLOORS: FistFloorDef[] = [
  {
    id: "base",
    levelTag: "B1",
    shortLabel: "Transit Base",
    title: "Rail Platform & Lower Approaches",
    summary: "Domestic freight spurs, heavy lifts, and diplomatic transit toward Grotsen Dominion.",
    places: ["Rail Platform", "Grotsen Dominion"],
    accentHex: "#b87a3d",
    yIndex: 0,
    radius: 2.35,
    height: 0.7,
  },
  {
    id: "core",
    levelTag: "L2",
    shortLabel: "Industrial Core",
    title: "Forge, Market Tunnel & Cistern",
    summary: "Weapon-smithing, ration stalls, and the West Cistern sustaining the Dome.",
    places: ["Forge", "Market Tunnel", "West Cistern"],
    accentHex: "#4b9aa6",
    yIndex: 1,
    radius: 2.15,
    height: 0.76,
  },
  {
    id: "mid",
    levelTag: "L3–4",
    shortLabel: "Care & Lore",
    title: "Archive, Infirmary & Nursery",
    summary: "Relic vault catalogs, medical wards, and the children's schooling galleries.",
    places: ["Archive", "Infirmary", "Nursery Wing"],
    accentHex: "#8d7ab8",
    yIndex: 2,
    radius: 1.98,
    height: 0.76,
  },
  {
    id: "command",
    levelTag: "F5",
    shortLabel: "Command",
    title: "Council Floor, Hall & Radio",
    summary: "Ministries, Evening Hall petitions, Dining Hall, and Voice of the Fist booth (91.4 FM).",
    places: ["Council Floor", "Evening Hall", "Radio Booth", "Dining Hall", "Reception Hall"],
    accentHex: "#e2aa3b",
    yIndex: 3,
    radius: 1.85,
    height: 0.82,
  },
  {
    id: "dome",
    levelTag: "F6",
    shortLabel: "The Dome",
    title: "Residential Quarters & Household",
    summary: "Private chambers of House Red Claw beneath the reinforced dome canopy.",
    places: ["Residential Hall"],
    accentHex: "#c9696b",
    yIndex: 4,
    radius: 1.65,
    height: 0.78,
  },
  {
    id: "surface",
    levelTag: "SURF",
    shortLabel: "Surface & Wall",
    title: "Surface Latch & Eastern Wall",
    summary: "Sealed surface hatch, watchtowers, and the perimeter wall facing the Lost Lines.",
    places: ["Surface Latch", "Eastern Wall"],
    accentHex: "#d1543d",
    yIndex: 5,
    radius: 1.48,
    height: 0.62,
  },
];

export const FLOOR_BY_ID: Record<FistFloorId, FistFloorDef> = Object.fromEntries(
  FIST_FLOORS.map((f) => [f.id, f]),
) as Record<FistFloorId, FistFloorDef>;

export function floorIdForPlace(place: string): FistFloorId {
  const p = place.trim().toLowerCase();
  for (const f of FIST_FLOORS) {
    if (f.places.some((name) => name.toLowerCase() === p)) return f.id;
  }
  if (/wall|gate|surface|latch|border/.test(p)) return "surface";
  if (/residential|chamber|bedroom|household|dome/.test(p)) return "dome";
  if (/forge|market|cistern|water|pump|store/.test(p)) return "core";
  if (/archive|library|infirmary|clinic|medical|nursery|school/.test(p)) return "mid";
  if (/rail|train|grotsen|dominion|tunnel/.test(p)) return "base";
  return "command";
}

export interface FactionNodeMeta {
  id: Faction;
  shortLabel: string;
  direction: string;
  colorHex: string;
  population: string;
  capital: string;
  radio: string;
  envoyKeywords: string[];
  /** Polar angle around The Fist in radians (0 = +X East). */
  angleRad: number;
  orbitRadius: number;
  summary: string;
}

export const FACTION_META: FactionNodeMeta[] = [
  {
    id: "Red Claws",
    shortLabel: "Red Claws",
    direction: "CENTER · THE FIST",
    colorHex: "#c94c38",
    population: "~12,500",
    capital: "Tunnel 12 · The Fist",
    radio: "91.4 FM · Voice of the Fist",
    envoyKeywords: ["dagmar", "elara", "wilhelmina", "ansgar", "samer", "luka", "konrad", "liese"],
    angleRad: 0,
    orbitRadius: 0,
    summary: "Military house holding the eastern shield with powered armor and deep munitions tunnels.",
  },
  {
    id: "Monarchia",
    shortLabel: "Monarchia",
    direction: "WEST · CONCORD",
    colorHex: "#d6a449",
    population: "~16,000",
    capital: "Crown Hub (Tunnel 23)",
    radio: "87.2 FM · The Crown Hour",
    envoyKeywords: ["adelheid", "moren", "seraphine", "aschen"],
    angleRad: Math.PI * 0.92,
    orbitRadius: 5.1,
    summary: "Six founding aristocratic houses balancing water, diplomacy, and registered labor.",
  },
  {
    id: "Grotsen Dominion",
    shortLabel: "Grotsen",
    direction: "NORTH-WEST · RAIL",
    colorHex: "#5f93ba",
    population: "Garrison State",
    capital: "Dominion Command",
    radio: "103.7 FM · State Broadcast",
    envoyKeywords: ["vera", "grotsen", "dreyer", "anton"],
    angleRad: Math.PI * 1.42,
    orbitRadius: 5.1,
    summary: "Commissar-led industrial state seeking reliable water and arms along northern rail links.",
  },
  {
    id: "Demos",
    shortLabel: "Demos",
    direction: "SOUTH · ASSEMBLY",
    colorHex: "#4ea38e",
    population: "Assembly Federation",
    capital: "Southern Assembly",
    radio: "95.1 FM · Free Assembly Radio",
    envoyKeywords: ["weiss", "johanna", "demos"],
    angleRad: Math.PI * 0.45,
    orbitRadius: 5.1,
    summary: "Civic assembly and technical guild protecting southern trade lines and local autonomy.",
  },
  {
    id: "Survivors",
    shortLabel: "Survivors",
    direction: "NORTH · GATE",
    colorHex: "#c28445",
    population: "Caravan Union",
    capital: "Outer Northern Belt",
    radio: "88.6 FM · The Drum",
    envoyKeywords: ["bohdan", "survivor", "caravan"],
    angleRad: Math.PI * 1.88,
    orbitRadius: 5.2,
    summary: "Displaced border caravans pressing at North Gate for safe passage, grain, and recognition.",
  },
];

export const FACTION_META_BY_ID: Record<Faction, FactionNodeMeta> = Object.fromEntries(
  FACTION_META.map((f) => [f.id, f]),
) as Record<Faction, FactionNodeMeta>;
