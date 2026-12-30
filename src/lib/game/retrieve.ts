import { cardsJson, excerpts, seedsJson } from "@/lib/canon/load";

const ALIAS: Record<string, string[]> = {
  "world-premise": ["world", "surface", "tunnel", "history", "war", "monster", "egunsentia"],
  "world-timeline": ["year", "timeline", "civil war", "famine", "bombard"],
  factions: ["monarchia", "grotsen", "demos", "survivor", "faction", "dominion"],
  "redclaws-overview": ["red claw", "mark iv", "latch", "armor", "military", "wall"],
  kinship: ["house", "wife", "kin", "succession", "marriage", "dagmar", "adelheid", "vera"],
  "cast-cards": ["elara", "luka", "dagmar", "voice", "know", "npc", "character"],
  "cast-cards-2": ["rask", "ilona", "tomas", "ludek", "ansgar", "samer", "guard"],
  "dome-building": ["dome", "hall", "floor", "fist", "architecture", "chamber"],
  "rules-core": ["rule", "roll", "d20", "agency", "christian"],
  "platform-day1": ["platform", "message", "panel", "status", "report", "briefing"],
  "state-registry": ["index", "support", "pressure", "treasury"],
  "world-surface": ["stalker", "latch", "throat", "choke", "sortie", "ashwalker", "surface", "topside"],
  "quest-bootstrap": ["quest", "thread", "envoy", "border"],
  seeds: ["seed", "blight", "cistern", "relic", "hook"],
  "daily-routine": ["schedule", "routine", "morning", "night"],
  "message-format": ["narrat", "scene", "format"],
  handoff: ["integrity", "canon"],
  situation: ["start", "situation"],
  "v41-household": ["wife", "dagmar", "adelheid", "vera", "household", "evening", "liese", "elara"],
  "v41-gates": ["gate", "north gate", "east gate", "west gate", "south gate", "wall", "border"],
  "v41-systems": ["vault", "atlas", "radio", "projector", "film", "trade", "relic", "advance"],
  "v41-intel": ["intelligence", "black layer", "elara", "secret", "informant"],
};

export function retrieveCanon(query: string): string {
  const q = query.toLowerCase();
  const scored: { key: string; score: number }[] = [];
  for (const [key, words] of Object.entries(ALIAS)) {
    const score = words.reduce((n, w) => n + (q.includes(w) ? 1 : 0), 0);
    if (score) scored.push({ key, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const keys = scored.slice(0, 4).map((s) => s.key);
  if (!keys.includes("rules-core")) keys.unshift("rules-core");
  if (!keys.includes("v41-household")) keys.push("v41-household");
  if (!keys.includes("situation")) keys.push("situation");

  const parts: string[] = [];
  let used = 0;
  for (const key of keys) {
    const block = excerpts[key];
    if (!block) continue;
    const text = block.text.slice(0, 4500);
    parts.push(`### ${key}\n${text}`);
    used += text.length;
    if (used > 12000) break;
  }

  const named = cardsJson.filter((c) => {
    const tokens = c.name.toLowerCase().replace(/[0-9,]/g, " ").split(/\s+/).filter((token) => token.length > 3);
    return tokens.some((token) => q.includes(token));
  });
  for (const c of named.slice(0, 4)) {
    parts.push(`### CARD ${c.name}\n${c.text}`);
  }

  const seedHits = seedsJson.filter((s) => {
    const title = s.text.toLowerCase();
    return (
      q.includes(s.id.toLowerCase()) ||
      title
        .split(" ")
        .slice(0, 6)
        .some((w) => w.length > 4 && q.includes(w))
    );
  });
  for (const s of seedHits.slice(0, 3)) parts.push(s.text);

  return parts.join("\n\n");
}

export { SYSTEM_CORE } from "./system-core";
