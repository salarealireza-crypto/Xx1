export type LoreStatus = "UNKNOWN" | "RUMOR" | "DISPUTED" | "PARTLY_KNOWN" | "KNOWN" | "RECOVERED";
export type LoreSourceTag = "CONFIRMED" | "OFFICIAL" | "INTEL" | "RUMOR";

export interface LoreAtlasItem {
  id: string;
  title: string;
  category: "Mystery" | "World" | "Faction" | "Relic" | "Person";
  status: LoreStatus;
  source: LoreSourceTag;
  summary: string;
  promptHook: string;
}

export const LORE_ATLAS: LoreAtlasItem[] = [
  {
    id: "azken-gizona",
    title: "Azken-Gizona",
    category: "Mystery",
    status: "UNKNOWN",
    source: "RUMOR",
    summary:
      "A pre-war phrase found in scratched tunnel tallies beyond the Lost Lines. Neither archive nor surface watch agrees whether it names a person, a place, or a warning.",
    promptHook: "Ask Relic-Keeper Emmerich Kolb what the Archive actually holds on Azken-Gizona.",
  },
  {
    id: "tunnel-18",
    title: "Tunnel 18 Collapse",
    category: "Mystery",
    status: "UNKNOWN",
    source: "INTEL",
    summary:
      "The sealed western spur vanished from official rail manifests after the second bombardment. Structural reports contradict eye-witness noise logs recorded beneath the bulkheads.",
    promptHook: "Order a confidential review of the sealed Tunnel 18 inspection records.",
  },
  {
    id: "sixth-carrier",
    title: "The Sixth Carrier · 108.0 MHz",
    category: "Mystery",
    status: "RUMOR",
    source: "RUMOR",
    summary:
      "Between midnight and 03:00, an unattributed carrier tone pulses at 108.0 MHz above the five faction bands. Samer logs repeating cadences that match no known metro transmitter.",
    promptHook: "Visit the Radio Booth and have Samer Vogt play the latest recording from 108.0 MHz.",
  },
  {
    id: "surface-habitability",
    title: "True Surface Habitability",
    category: "World",
    status: "UNKNOWN",
    source: "OFFICIAL",
    summary:
      "Ash readings fluctuate between lethal bands and bafflingly mild pockets beyond the 20 km cleared belt. Long-range lantern crews disagree on whether the sky is clearing or shifting.",
    promptHook: "Brief Commander Ansgar Red on the newest Surface Watch soil and wind samples.",
  },
  {
    id: "other-humans",
    title: "Other Human Enclaves",
    category: "Mystery",
    status: "DISPUTED",
    source: "RUMOR",
    summary:
      "Caravan elders with Bohdan speak of distant lamp-signals across the ash flats beyond the northern three-line rail. Monarchian scouts dismiss them as heat mirages or stalker lures.",
    promptHook: "Question Envoy Bohdan on rumors of distant human enclaves beyond the rail.",
  },
  {
    id: "prewar-films",
    title: "Pre-War Film Vaults",
    category: "Relic",
    status: "PARTLY_KNOWN",
    source: "CONFIRMED",
    summary:
      "Recovered celluloid reels survive only after cleansing and quarantine. Each intact frame shows unruined skies, cities, and routines younger citizens struggle to believe were real.",
    promptHook: "Check with the Archive on the cleansing status of any recovered pre-war film reels.",
  },
  {
    id: "mark-iv-armor",
    title: "Mark IV Powered Armor",
    category: "World",
    status: "KNOWN",
    source: "CONFIRMED",
    summary:
      "Roughly 1,000 irreplaceable suits uphold House Red Claw's eastern shield. Retired elders pass armor to youths turning 20; one armored warrior equals ten regular soldiers.",
    promptHook: "Inspect the armor maintenance ledger and readiness rotation with Dagmar.",
  },
  {
    id: "civil-war-one",
    title: "Civil War I & The Reckoning",
    category: "Faction",
    status: "DISPUTED",
    source: "OFFICIAL",
    summary:
      "Christian Red I seized the munitions tunnels and broke rival lines with unmatched brutality. Inside the Fist it is framed as survival; beyond the gates it remains an open wound.",
    promptHook: "Discuss how neighboring enclaves currently frame House Red Claw's history.",
  },
  {
    id: "rainer-von-moren",
    title: "Lord Rainer von Moren (58)",
    category: "Person",
    status: "KNOWN",
    source: "OFFICIAL",
    summary:
      "High Seat of Monarchia's six-family Concord in Tunnel 23 (Crown Hub). Adelheid's line binds the Fist to his diplomatic network, yet the Concord itself is split over reform.",
    promptHook: "Ask Adelheid von Moren how Lord Rainer views the current balance of the Concord.",
  },
  {
    id: "black-layer",
    title: "Black Layer Directorate",
    category: "Faction",
    status: "KNOWN",
    source: "INTEL",
    summary:
      "Compartmentalized counterintelligence network known only to Christian Red IV and Elara Red. Verifies contradictions and rumor chains without claiming omniscience.",
    promptHook: "Meet Elara Red privately to review the latest Black Layer contradiction brief.",
  },
];

export interface WeeklyRhythmDay {
  day: string;
  short: string;
  rite: string;
  detail: string;
  promptHook: string;
}

export const WEEKLY_RHYTHM: WeeklyRhythmDay[] = [
  {
    day: "Ironday",
    short: "Iron",
    rite: "Council of Representatives",
    detail: "Morning briefing and ministerial ledger review.",
    promptHook: "Convene the Ironday Council of Representatives on Floor 5.",
  },
  {
    day: "Voiceday",
    short: "Voice",
    rite: "Public Address · 14:30",
    detail: "Live broadcast over 91.4 FM Voice of the Fist.",
    promptHook: "Prepare and deliver the 14:30 Voiceday Public Address with Samer Vogt.",
  },
  {
    day: "Watchday",
    short: "Watch",
    rite: "Gate & Armor Inspection",
    detail: "Walk the four gates, Surface Latch, and munitions lines.",
    promptHook: "Begin the Watchday inspection starting at Eastern Wall with Dagmar.",
  },
  {
    day: "Marketday",
    short: "Market",
    rite: "Envoys & Foreign Trade",
    detail: "Hear caravan petitions, rail tariffs, and trade bids.",
    promptHook: "Open the Marketday envoy hall for foreign traders and Survivor delegates.",
  },
  {
    day: "Ashday",
    short: "Ash",
    rite: "House & Remembrance",
    detail: "Household dinner, rites, and time beneath the Dome.",
    promptHook: "Gather the household for the Ashday meal and quiet evening beneath the Dome.",
  },
];

export const RELIC_PIPELINE_STAGES = [
  { id: "recovery", label: "Recovery", desc: "Retrieved by Surface Watch sortie" },
  { id: "cleansing", label: "Cleansing", desc: "Wash & ash quarantine annex" },
  { id: "identification", label: "Identify", desc: "Cataloged by Emmerich Kolb" },
  { id: "disposition", label: "Review", desc: "Vault, projector, or seal" },
] as const;

export interface RadioBulletin {
  frequency: number;
  tag: LoreSourceTag;
  bulletin: string;
  promptHook: string;
}

export const RADIO_BULLETINS: RadioBulletin[] = [
  {
    frequency: 91.4,
    tag: "OFFICIAL",
    bulletin:
      "Voice of the Fist (Samer Vogt): Morning shift rotations hold steady at Eastern Wall. Citizens are advised to log ration stamps before evening bell.",
    promptHook: "Ask Samer Vogt what he kept off the 91.4 FM morning broadcast.",
  },
  {
    frequency: 87.2,
    tag: "OFFICIAL",
    bulletin:
      "The Crown Hour (Monarchia): Six-House Concord reports routine water transfers through Tunnel 23; court observers await the Fist's reply.",
    promptHook: "Review Monarchia's latest 87.2 FM broadcast with Adelheid von Moren.",
  },
  {
    frequency: 103.7,
    tag: "CONFIRMED",
    bulletin:
      "State Broadcast (Grotsen): Northern rail freight remains on priority escort. Garrison commissars cite cistern reserves as top diplomatic priority.",
    promptHook: "Ask Vera Grotsen to read between the lines of the 103.7 FM broadcast.",
  },
  {
    frequency: 95.1,
    tag: "RUMOR",
    bulletin:
      "Free Assembly Radio (Demos): Southern guild delegates demand transparent rail tolls and debate water parity ahead of the next assembly vote.",
    promptHook: "Check with Elara whether Demos's 95.1 FM rhetoric reflects real unrest.",
  },
  {
    frequency: 88.6,
    tag: "RUMOR",
    bulletin:
      "The Drum (Survivors): Caravan signals report cold ash squalls beyond the North Gate ditch line. Families press for winter passage.",
    promptHook: "Respond to the Survivor appeals carried on 88.6 FM at North Gate.",
  },
  {
    frequency: 108.0,
    tag: "INTEL",
    bulletin:
      "Sixth Carrier (Unattributed): Low rhythmic ticking repeats in groups of four after midnight, fading whenever northern lamps switch off.",
    promptHook: "Go to the Radio Booth and investigate the 108.0 MHz carrier signal personally.",
  },
];

export function bulletinForFrequency(freq: number): RadioBulletin | undefined {
  return RADIO_BULLETINS.find((b) => Math.abs(b.frequency - freq) < 0.08);
}

export function statusColor(status: LoreStatus): string {
  switch (status) {
    case "KNOWN":
    case "RECOVERED":
      return "border-emerald-500/45 bg-emerald-950/40 text-emerald-300";
    case "PARTLY_KNOWN":
      return "border-sky-400/45 bg-sky-950/40 text-sky-200";
    case "DISPUTED":
      return "border-amber-400/50 bg-amber-950/40 text-amber-200";
    case "RUMOR":
      return "border-orange-400/45 bg-orange-950/40 text-orange-200";
    default:
      return "border-line-strong bg-bg text-fg-subtle";
  }
}

export function sourceColor(tag: LoreSourceTag): string {
  switch (tag) {
    case "CONFIRMED":
      return "border-emerald-500/40 text-emerald-300";
    case "OFFICIAL":
      return "border-sky-400/40 text-sky-200";
    case "INTEL":
      return "border-red-500/45 text-red-200";
    default:
      return "border-amber-400/40 text-amber-200";
  }
}
