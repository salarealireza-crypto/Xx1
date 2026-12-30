import { cleanName } from "./sim/npc";

export const CHARACTER_PORTRAITS: Record<string, string> = {
  dagmar: "/src/assets/images/dagmar_red_2d_1798669529604.jpg",
  adelheid: "/src/assets/images/adelheid_moren_2d_1798669530026.jpg",
  vera: "/src/assets/images/vera_grotsen_2d_1798669531843.jpg",
  elara: "/src/assets/images/elara_red_2d_1798669531611.jpg",
  seraphine: "/src/assets/images/seraphine_aschen_2d_1798669531950.jpg",
  johanna: "/src/assets/images/johanna_weiss_2d_1798669532542.jpg",
  samer: "/src/assets/images/samer_vogt_2d_1798670109988.jpg",
  dreyer: "/src/assets/images/anton_dreyer_2d_1798670109837.jpg",
  anton: "/src/assets/images/anton_dreyer_2d_1798670109837.jpg",
  bohdan: "/src/assets/images/envoy_bohdan_2d_1798670111618.jpg",
  tomas: "/src/assets/images/tomas_hesse_2d_1798670111295.jpg",
  emmerich: "/src/assets/images/emmerich_kolb_2d_1798670112367.jpg",
  luka: "/src/assets/images/luka_vahl_portrait_1798669279953.jpg",
  konrad: "/src/assets/images/konrad_red_portrait_1798669280987.jpg",
  liese: "/src/assets/images/liese_red_portrait_1798669282004.jpg",
  wilhelmina: "/src/assets/images/wilhelmina_red_portrait_1798669281367.jpg",
  ansgar: "/src/assets/images/ansgar_red_portrait_1798669282407.jpg",
};

export const HALL_BACKGROUNDS = {
  council: "/src/assets/images/council_hall_bg_1798670112977.jpg",
  chamber: "/art/chamber.jpg",
  hall: "/art/hall.jpg",
  eastGate: "/src/assets/images/east_gate_1798668384964.jpg",
  northGate: "/src/assets/images/north_gate_1798668379354.jpg",
  westGate: "/src/assets/images/west_gate_1798668381047.jpg",
  southGate: "/src/assets/images/south_gate_1798668381095.jpg",
} as const;

export function hallBackgroundForLocation(locationText: string): { src: string; label: string } {
  const s = locationText.toLowerCase();
  if (/east/.test(s) && /gate|wall|monument|lost/.test(s)) return { src: HALL_BACKGROUNDS.eastGate, label: "Eastern Wall" };
  if (/north/.test(s) && /gate|border|caravan/.test(s)) return { src: HALL_BACKGROUNDS.northGate, label: "North Gate" };
  if (/west/.test(s) && /gate|monarch/.test(s)) return { src: HALL_BACKGROUNDS.westGate, label: "West Gate" };
  if (/south/.test(s) && /gate|logistics|rail/.test(s)) return { src: HALL_BACKGROUNDS.southGate, label: "South Gate" };
  if (/surface|latch|wall/.test(s)) return { src: HALL_BACKGROUNDS.eastGate, label: "Surface Watch" };
  if (/council|command|radio|ministry|briefing|office|floor 5/.test(s)) {
    return { src: HALL_BACKGROUNDS.council, label: "Command Hall" };
  }
  if (/evening|banquet|reception|dining|audience|hall/.test(s)) {
    return { src: HALL_BACKGROUNDS.hall, label: "Evening Hall" };
  }
  return { src: HALL_BACKGROUNDS.chamber, label: "The Dome" };
}

const TITLE_PREFIXES = new Set([
  "grandmother",
  "commander",
  "warden",
  "countess",
  "commissar",
  "delegate",
  "envoy",
  "lady",
  "lord",
  "master",
  "chief",
  "captain",
  "sister",
  "brother",
  "doctor",
  "dr",
  "overseer",
  "scribe",
  "minister",
  "sergeant",
  "keeper",
  "relic-keeper",
  "nurse",
  "clerk",
  "matron",
  "elder",
  "marshal",
  "officer",
]);

function nameTokens(raw: string): string[] {
  return cleanName(raw)
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Resolve a generated 2D portrait URL for a character name, stripping rank/kin prefixes. */
export function portraitFor(rawName: string): string | undefined {
  const tokens = nameTokens(rawName);
  for (const tok of tokens) {
    if (TITLE_PREFIXES.has(tok)) continue;
    if (CHARACTER_PORTRAITS[tok]) return CHARACTER_PORTRAITS[tok];
  }
  return undefined;
}

/** Extract a clean 1–2 letter monogram for characters without a painted portrait yet. */
export function initialsFor(rawName: string): string {
  const significant = nameTokens(rawName).filter((t) => !TITLE_PREFIXES.has(t));
  const pool = significant.length ? significant : nameTokens(rawName);
  if (!pool.length) return "??";
  if (pool.length === 1) return pool[0].slice(0, 2).toUpperCase();
  return `${pool[0][0]}${pool[pool.length - 1][0]}`.toUpperCase();
}

export interface AvatarTheme {
  border: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
  glyph: string;
}

export function avatarThemeFor(roleOrGroup = "", faction = ""): AvatarTheme {
  const key = `${roleOrGroup} ${faction}`.toLowerCase();
  if (/monarch|moren|aschen|crown|diplom/.test(key)) {
    return { border: "border-amber-500/45", bgFrom: "#282015", bgTo: "#110f0d", accent: "#d8a852", glyph: "#f2dfb5" };
  }
  if (/grotsen|dominion|dreyer|commissar/.test(key)) {
    return { border: "border-sky-500/40", bgFrom: "#15212b", bgTo: "#0e1013", accent: "#6fa0c7", glyph: "#cce0f0" };
  }
  if (/demos|weiss|assembly|guild/.test(key)) {
    return { border: "border-teal-500/40", bgFrom: "#132420", bgTo: "#0e1110", accent: "#58ad99", glyph: "#c8eae1" };
  }
  if (/survivor|bohdan|caravan|union/.test(key)) {
    return { border: "border-orange-500/40", bgFrom: "#261b12", bgTo: "#100e0c", accent: "#c78642", glyph: "#edd2b0" };
  }
  if (/iron guard|black layer|intel|shadow|security|soldier|wall|watch/.test(key)) {
    return { border: "border-red-500/45", bgFrom: "#281412", bgTo: "#100d0c", accent: "#c94c38", glyph: "#f0c8c0" };
  }
  if (/medical|infirmary|archive|relic|radio|scribe|nursery|science|engineer|water|forge/.test(key)) {
    return { border: "border-violet-400/35", bgFrom: "#1d1a26", bgTo: "#0f0e12", accent: "#9e8ec7", glyph: "#ddd6ee" };
  }
  return { border: "border-line-strong", bgFrom: "#201e1c", bgTo: "#0e0d0c", accent: "#c49a52", glyph: "#e6dfd4" };
}
