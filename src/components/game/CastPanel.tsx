import { useMemo, useState } from "react";
import { Building2, Flag, Search, Users } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  FACTION_META,
  FACTION_META_BY_ID,
  FIST_FLOORS,
  FLOOR_BY_ID,
  floorIdForPlace,
  type FistFloorId,
} from "@/lib/game/fist-map";
import { CAST } from "@/lib/game/kernel";
import { submitAction } from "@/lib/game/play";
import { availabilityLabel, castNow } from "@/lib/game/presence";
import type { Faction } from "@/lib/game/sim/banquet";
import { blocWord, diplomaticAssessment, type FactionState } from "@/lib/game/sim/factions";
import { cleanName, type NpcNow } from "@/lib/game/sim/npc";
import { useGame } from "@/lib/game/store";
import type { CastCard } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { CharacterAvatar } from "./CharacterAvatar";
import { FistAtlas3D } from "./FistAtlas3D";

type CastTab = "fist" | "factions" | "all";

interface EnrichedNpc {
  card: CastCard;
  key: string;
  presence?: NpcNow;
  floorId: FistFloorId;
}

function treatyBadgeTone(treaty: FactionState["treaty"] | undefined): string {
  if (treaty === "alliance") return "border-emerald-500/45 bg-emerald-950/50 text-emerald-300";
  if (treaty === "trade") return "border-amber-400/45 bg-amber-950/50 text-amber-200";
  if (treaty === "armistice") return "border-sky-400/45 bg-sky-950/50 text-sky-200";
  return "border-line-strong bg-bg text-fg-subtle";
}

function riskBadgeTone(risk: string): string {
  if (risk === "high") return "border-red-500/50 bg-red-950/45 text-red-200";
  if (risk === "guarded") return "border-amber-400/45 bg-amber-950/45 text-amber-200";
  return "border-emerald-500/40 bg-emerald-950/40 text-emerald-300";
}

function NpcCard({
  item,
  onSeek,
  showFloorTag,
}: {
  item: EnrichedNpc;
  onSeek: (name: string) => void;
  showFloorTag?: boolean;
}) {
  const { card, presence, floorId } = item;
  const floor = FLOOR_BY_ID[floorId];

  return (
    <article className="rounded-xl border border-line bg-bg p-3 transition-colors hover:border-line-strong">
      <div className="flex gap-3">
        <CharacterAvatar name={card.name} role={`${card.role} ${card.group ?? ""}`} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {card.group ? (
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-fg-subtle">
                {card.group}
              </span>
            ) : null}
            {showFloorTag ? (
              <span
                className="rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em]"
                style={{ borderColor: `${floor.accentHex}66`, color: floor.accentHex }}
              >
                {floor.levelTag} · {floor.shortLabel}
              </span>
            ) : null}
          </div>
          <h3 className="mt-0.5 truncate font-display text-base font-semibold text-fg">
            {card.name}
            {card.age ? <span className="ml-1.5 font-sans text-xs font-normal text-fg-muted">{card.age}</span> : null}
          </h3>
          <p className="truncate text-xs text-fg-muted">{card.role || "Resident"}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[9px] uppercase">
            <span
              className={cn(
                "rounded border px-1.5 py-0.5",
                presence?.available
                  ? "border-emerald-500/40 bg-emerald-950/35 text-emerald-300"
                  : "border-amber-400/40 bg-amber-950/35 text-amber-200",
              )}
            >
              {presence ? availabilityLabel(presence) : "unlisted"}
            </span>
            {presence ? (
              <span className="truncate text-fg-subtle">
                {presence.place} · {presence.activity}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {card.look ? (
        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-fg-muted">{card.look}</p>
      ) : null}
      {card.relationships ? (
        <p className="mt-1.5 rounded border border-line/70 bg-bg-elevated/70 px-2.5 py-1.5 text-[11px] leading-snug text-fg-muted">
          <span className="mr-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-fg-subtle">Links</span>
          {card.relationships}
        </p>
      ) : null}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[9px] text-fg-subtle">
          {card.loreStatus ? card.loreStatus.replaceAll("_", " ") : ""}
        </span>
        <button
          type="button"
          onClick={() => onSeek(card.name)}
          className="rounded border border-amber-400/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-amber-200 hover:border-amber-400 hover:bg-amber-950/40"
        >
          Seek out
        </button>
      </div>
    </article>
  );
}

export function CastPanel() {
  const [tab, setTab] = useState<CastTab>("fist");
  const [q, setQ] = useState("");
  const [selectedFloor, setSelectedFloor] = useState<FistFloorId>("command");
  const [selectedFaction, setSelectedFaction] = useState<Faction | null>(null);

  const p4 = useGame((s) => s.p4);
  const world = useGame((s) => s.world);
  const closePlatform = useGame((s) => s.closePlatform);

  const { enriched, byFloor, floorCounts } = useMemo(() => {
    const presenceByName = new Map<string, NpcNow>();
    for (const row of castNow(p4, world.dayIndex, world.clock.time)) {
      presenceByName.set(cleanName(row.name), row);
    }

    const floors: Record<FistFloorId, EnrichedNpc[]> = {
      surface: [],
      dome: [],
      command: [],
      mid: [],
      core: [],
      base: [],
    };
    const counts: Record<FistFloorId, number> = {
      surface: 0,
      dome: 0,
      command: 0,
      mid: 0,
      core: 0,
      base: 0,
    };

    const list: EnrichedNpc[] = CAST.map((card) => {
      const key = cleanName(card.name);
      const presence = presenceByName.get(key);
      const floorId = floorIdForPlace(presence?.place ?? card.day ?? card.role ?? "");
      const item: EnrichedNpc = { card, key, presence, floorId };
      floors[floorId].push(item);
      counts[floorId] += 1;
      return item;
    });

    return { enriched: list, byFloor: floors, floorCounts: counts };
  }, [p4, world.dayIndex, world.clock.time]);

  const query = q.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!query) return [];
    return enriched.filter(
      (item) =>
        item.card.name.toLowerCase().includes(query) ||
        (item.card.role ?? "").toLowerCase().includes(query) ||
        (item.card.group ?? "").toLowerCase().includes(query) ||
        (item.presence?.place ?? "").toLowerCase().includes(query) ||
        FLOOR_BY_ID[item.floorId].shortLabel.toLowerCase().includes(query) ||
        (item.card.relationships ?? "").toLowerCase().includes(query),
    );
  }, [enriched, query]);

  const highlightedFloor: FistFloorId | null = searchResults.length ? searchResults[0].floorId : null;

  const activeFloorDef = FLOOR_BY_ID[selectedFloor];
  const activeFloorNpcs = byFloor[selectedFloor];

  const activeFactionState = useMemo(() => {
    const id = selectedFaction ?? "Monarchia";
    return p4.factions.find((f) => f.id === id);
  }, [p4.factions, selectedFaction]);

  const activeFactionMeta = activeFactionState ? FACTION_META_BY_ID[activeFactionState.id] : undefined;

  const activeFactionReports = useMemo(() => {
    if (!activeFactionState) return [];
    const reports = (p4.reports ?? []).filter((r) => r.faction === activeFactionState.id);
    return reports.slice(0, 4);
  }, [p4.reports, activeFactionState]);

  const activeFactionNpcs = useMemo(() => {
    if (!activeFactionMeta) return [];
    const kws = activeFactionMeta.envoyKeywords;
    return enriched.filter((item) => {
      const hay = `${item.card.name} ${item.card.role} ${item.card.group ?? ""} ${item.card.relationships ?? ""}`.toLowerCase();
      return kws.some((k) => hay.includes(k));
    }).slice(0, 8);
  }, [enriched, activeFactionMeta]);

  const handleSeek = (name: string) => {
    void submitAction(`I look for ${name} and speak with them.`);
    closePlatform();
  };

  const handleSelectFloor = (id: FistFloorId) => {
    setSelectedFloor(id);
    setSelectedFaction(null);
    setTab("fist");
  };

  const handleSelectFaction = (id: Faction) => {
    setSelectedFaction(id);
    setTab("factions");
  };

  const relationFor = (id: Faction): number => {
    const map = p4.relations;
    if (!map) return 0;
    if (typeof map[id] === "number") return map[id];
    const first = id.toLowerCase().split(" ")[0];
    for (const [k, v] of Object.entries(map)) {
      if (k.toLowerCase().includes(first)) return Number(v) || 0;
    }
    return 0;
  };

  const tabs: { id: CastTab; label: string; icon: typeof Building2; count?: number }[] = [
    { id: "fist", label: "The Fist", icon: Building2 },
    { id: "factions", label: "Factions", icon: Flag, count: p4.factions.length },
    { id: "all", label: "All Cast", icon: Users, count: enriched.length },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-elevated text-fg">
      {/* Compact Header & Search */}
      <header className="shrink-0 border-b border-line bg-bg px-3 py-2.5 sm:px-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-fg-subtle">
              Personnel & Geopolitics · {world.clock.time}
            </p>
            <h2 className="font-display text-lg font-semibold text-fg">Cast & Factions</h2>
          </div>
          <span className="rounded border border-line-strong bg-bg-elevated px-2 py-0.5 font-mono text-[9px] uppercase text-fg-muted">
            {enriched.length} NPCs
          </span>
        </div>

        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search any resident, role, floor, or faction..."
            className="h-8 w-full rounded-md border border-line bg-bg-elevated pl-8 pr-3 text-xs text-fg outline-none placeholder:text-fg-subtle focus:border-amber-400/50"
          />
        </div>

        <nav className="mt-2 grid grid-cols-3 gap-1" aria-label="Cast sections">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  if (t.id === "factions" && !selectedFaction) setSelectedFaction("Monarchia");
                }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md border py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors",
                  active
                    ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                    : "border-transparent text-fg-muted hover:bg-bg-subtle/60 hover:text-fg",
                )}
              >
                <Icon className="size-3" />
                <span>{t.label}</span>
                {t.count !== undefined ? (
                  <span className="text-[8px] text-fg-subtle">{t.count}</span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Interactive 3D Cutaway of The Fist + Orbital Faction Nodes */}
      <FistAtlas3D
        selectedFloor={tab === "fist" && !selectedFaction ? selectedFloor : null}
        selectedFaction={selectedFaction}
        highlightedFloor={highlightedFloor}
        leaderFloor={floorIdForPlace(`${world.clock.floor} ${world.clock.location}`)}
        floorCounts={floorCounts}
        factions={p4.factions}
        onSelectFloor={handleSelectFloor}
        onSelectFaction={handleSelectFaction}
      />

      {/* Scrollable Floor / Faction / Search Details */}
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 p-3 sm:p-4">
          {query ? (
            <>
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200">
                  Matches · {searchResults.length}
                </p>
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="font-mono text-[9px] uppercase text-fg-subtle hover:text-fg"
                >
                  Clear
                </button>
              </div>
              {searchResults.length ? (
                searchResults.map((item) => (
                  <NpcCard key={item.key} item={item} onSeek={handleSeek} showFloorTag />
                ))
              ) : (
                <p className="rounded-lg border border-line bg-bg p-4 text-xs text-fg-muted">
                  No residents matched “{q}”.
                </p>
              )}
            </>
          ) : tab === "fist" ? (
            <>
              {/* Quick Floor Selector Pills */}
              <div className="flex flex-wrap gap-1">
                {[...FIST_FLOORS].reverse().map((f) => {
                  const active = selectedFloor === f.id && !selectedFaction;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSelectFloor(f.id)}
                      style={active ? { borderColor: f.accentHex, color: f.accentHex } : undefined}
                      className={cn(
                        "rounded border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors",
                        active ? "bg-bg text-fg" : "border-line bg-bg/60 text-fg-subtle hover:text-fg",
                      )}
                    >
                      {f.levelTag} <span className="ml-1 text-fg-muted">{floorCounts[f.id]}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Floor Header */}
              <section
                className="rounded-xl border bg-bg p-3"
                style={{ borderColor: `${activeFloorDef.accentHex}55` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p
                      className="font-mono text-[9px] uppercase tracking-[0.18em]"
                      style={{ color: activeFloorDef.accentHex }}
                    >
                      {activeFloorDef.levelTag} · {activeFloorDef.shortLabel}
                    </p>
                    <h3 className="mt-0.5 font-display text-lg font-semibold text-fg">
                      {activeFloorDef.title}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded border border-line-strong px-2 py-0.5 font-mono text-[9px] uppercase text-fg-muted">
                    {activeFloorNpcs.length} here now
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-fg-muted">{activeFloorDef.summary}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {activeFloorDef.places.map((p) => (
                    <span
                      key={p}
                      className="rounded border border-line bg-bg-elevated px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-fg-subtle"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </section>

              {activeFloorNpcs.length ? (
                activeFloorNpcs.map((item) => (
                  <NpcCard key={item.key} item={item} onSeek={handleSeek} />
                ))
              ) : (
                <p className="rounded-lg border border-line bg-bg p-4 text-xs text-fg-muted">
                  No listed residents are currently scheduled on this floor at {world.clock.time}.
                </p>
              )}
            </>
          ) : tab === "factions" ? (
            <>
              {/* 5-Faction Quick Selector Strip */}
              <div className="flex flex-wrap gap-1">
                {FACTION_META.map((fm) => {
                  const active = (selectedFaction ?? "Monarchia") === fm.id;
                  return (
                    <button
                      key={fm.id}
                      type="button"
                      onClick={() => handleSelectFaction(fm.id)}
                      style={active ? { borderColor: fm.colorHex, color: fm.colorHex } : undefined}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em]",
                        active ? "bg-bg" : "border-line bg-bg/60 text-fg-subtle hover:text-fg",
                      )}
                    >
                      <span className="size-1.5 rounded-full" style={{ backgroundColor: fm.colorHex }} />
                      {fm.shortLabel}
                    </button>
                  );
                })}
              </div>

              {activeFactionState && activeFactionMeta ? (() => {
                const assessment = diplomaticAssessment(activeFactionState, relationFor(activeFactionState.id));
                const cohesion = blocWord(activeFactionState.blocs);
                return (
                  <div className="space-y-3">
                    <section
                      className="rounded-xl border bg-bg p-3.5"
                      style={{ borderColor: `${activeFactionMeta.colorHex}66` }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p
                            className="font-mono text-[9px] uppercase tracking-[0.18em]"
                            style={{ color: activeFactionMeta.colorHex }}
                          >
                            {activeFactionMeta.direction}
                          </p>
                          <h3 className="mt-0.5 font-display text-xl font-semibold text-fg">
                            {activeFactionState.id}
                          </h3>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em]",
                            treatyBadgeTone(activeFactionState.treaty),
                          )}
                        >
                          {activeFactionState.treaty ?? "none"}
                        </span>
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
                        {activeFactionMeta.summary}
                      </p>

                      {/* Official Diplomatic Read (no hidden sim numbers exposed!) */}
                      <div className="mt-3 grid grid-cols-2 gap-1.5 font-mono text-[9px] uppercase">
                        <div className="rounded border border-line bg-bg-elevated px-2 py-1.5">
                          <span className="block text-[8px] text-fg-subtle">Standing</span>
                          <span className="text-fg">{assessment.standing}</span>
                        </div>
                        <div className={cn("rounded border px-2 py-1.5", riskBadgeTone(assessment.risk))}>
                          <span className="block text-[8px] opacity-80">Risk</span>
                          <span>{assessment.risk}</span>
                        </div>
                        <div className="rounded border border-line bg-bg-elevated px-2 py-1.5">
                          <span className="block text-[8px] text-fg-subtle">Leverage</span>
                          <span className="text-fg">{assessment.leverage}</span>
                        </div>
                        <div className="rounded border border-line bg-bg-elevated px-2 py-1.5">
                          <span className="block text-[8px] text-fg-subtle">Internal Blocs</span>
                          <span className="text-fg">{cohesion}</span>
                        </div>
                      </div>

                      <p className="mt-2.5 rounded border border-line/70 bg-bg-elevated/60 px-2.5 py-2 text-xs text-fg-muted">
                        {assessment.summary}
                      </p>

                      <dl className="mt-2.5 space-y-1.5 text-xs">
                        <div>
                          <dt className="font-mono text-[8px] uppercase tracking-[0.14em] text-fg-subtle">Agenda</dt>
                          <dd className="text-fg">{activeFactionState.agenda}</dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[8px] uppercase tracking-[0.14em] text-fg-subtle">Last Activity</dt>
                          <dd className="text-fg-muted">{activeFactionState.lastAction}</dd>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div>
                            <dt className="font-mono text-[8px] uppercase tracking-[0.14em] text-fg-subtle">Capital</dt>
                            <dd className="text-fg-muted">{activeFactionMeta.capital}</dd>
                          </div>
                          <div>
                            <dt className="font-mono text-[8px] uppercase tracking-[0.14em] text-fg-subtle">Radio</dt>
                            <dd className="text-fg-muted">{activeFactionMeta.radio}</dd>
                          </div>
                        </div>
                      </dl>

                      {activeFactionState.dependsOn?.length ? (
                        <div className="mt-3">
                          <p className="mb-1 font-mono text-[8px] uppercase tracking-[0.14em] text-fg-subtle">
                            Supply & Treaty Links
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {activeFactionState.dependsOn.map((dep) => {
                              const depMeta = FACTION_META_BY_ID[dep];
                              return (
                                <button
                                  key={dep}
                                  type="button"
                                  onClick={() => handleSelectFaction(dep)}
                                  style={depMeta ? { borderColor: `${depMeta.colorHex}66` } : undefined}
                                  className="rounded border bg-bg-elevated px-2 py-0.5 font-mono text-[9px] uppercase text-fg hover:text-amber-200"
                                >
                                  → {dep}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void submitAction(`Request an intelligence and diplomatic briefing on ${activeFactionState.id}.`);
                            closePlatform();
                          }}
                          className="rounded border border-amber-400/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-amber-200 hover:border-amber-400"
                        >
                          Request Briefing
                        </button>
                      </div>
                    </section>

                    {activeFactionReports.length ? (
                      <section className="space-y-1.5">
                        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-fg-subtle">
                          Latest Reports
                        </p>
                        {activeFactionReports.map((r, i) => (
                          <div key={`${r.faction}-${i}`} className="rounded-lg border border-line bg-bg px-3 py-2 text-xs">
                            <span className="mr-2 rounded border border-line-strong px-1.5 py-0.5 font-mono text-[8px] uppercase text-amber-200">
                              {r.credibility}
                            </span>
                            <span className="text-fg-muted">{r.text}</span>
                          </div>
                        ))}
                      </section>
                    ) : null}

                    {activeFactionNpcs.length ? (
                      <section className="space-y-2">
                        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-fg-subtle">
                          Key Representatives & Contacts
                        </p>
                        {activeFactionNpcs.map((item) => (
                          <NpcCard key={item.key} item={item} onSeek={handleSeek} showFloorTag />
                        ))}
                      </section>
                    ) : null}
                  </div>
                );
              })() : null}
            </>
          ) : (
            <>
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-fg-subtle">
                Complete Registry · {enriched.length} Characters
              </p>
              {enriched.map((item) => (
                <NpcCard key={item.key} item={item} onSeek={handleSeek} showFloorTag />
              ))}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
