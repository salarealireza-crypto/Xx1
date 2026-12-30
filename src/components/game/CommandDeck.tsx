import { useMemo, useState } from "react";
import {
  Archive,
  ChevronLeft,
  Clock,
  Inbox,
  Radio,
  Search,
  Shield,
  Terminal,
  Users,
  X,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { submitAction, flushSave } from "@/lib/game/play";
import {
  bulletinForFrequency,
  LORE_ATLAS,
  RELIC_PIPELINE_STAGES,
  sourceColor,
  statusColor,
  WEEKLY_RHYTHM,
  type LoreAtlasItem,
} from "@/lib/game/lore-atlas";
import { castNow, availabilityLabel } from "@/lib/game/presence";
import { useGame } from "@/lib/game/store";
import type { GateVisual, PolicyKind } from "@/lib/game/types";
import { PANEL_BY_ID, PANEL_REGISTRY } from "@/lib/platform/registry";
import { cn } from "@/lib/utils";
import { CharacterAvatar } from "./CharacterAvatar";
import { V45PanelBody } from "./V45PanelBody";

type ConsoleTab = "command" | "inbox" | "house" | "ops" | "archive";
type ArchiveSub = "lore" | "chronicle" | "events" | "vaults" | "films" | "desks";
type LoreCategoryFilter = "All" | LoreAtlasItem["category"];

const GATE_PAINTINGS: Record<string, string> = {
  north: "/src/assets/images/north_gate_1798668379354.jpg",
  east: "/src/assets/images/east_gate_1798668384964.jpg",
  west: "/src/assets/images/west_gate_1798668381047.jpg",
  south: "/src/assets/images/south_gate_1798668381095.jpg",
};

function gateVisualState(state: string): GateVisual {
  const normalized = state.trim().toLowerCase();
  if (normalized === "engaged" || normalized === "combat") return "combat";
  if (normalized === "breach") return "breach";
  if (normalized === "destroyed") return "destroyed";
  return "normal";
}

const GATE_TONE: Record<GateVisual, string> = {
  normal: "",
  combat: "contrast-110 saturate-125 sepia-[0.25] hue-rotate-[-18deg]",
  breach: "contrast-125 brightness-90 saturate-150 sepia-[0.45] hue-rotate-[-32deg]",
  destroyed: "grayscale contrast-125 brightness-55",
};

const GATE_BADGE: Record<GateVisual, string> = {
  normal: "border-emerald-500/40 bg-emerald-950/75 text-emerald-300",
  combat: "border-amber-400/70 bg-amber-950/85 text-amber-200",
  breach: "border-red-500/80 bg-red-950/90 text-red-200",
  destroyed: "border-zinc-400/70 bg-black/90 text-zinc-200",
};

const POLICIES: PolicyKind[] = ["normal", "ration", "reserve", "repair", "trade"];

function MeterBar({ value, max = 10, tone = "amber" }: { value: number; max?: number; tone?: "amber" | "red" | "emerald" }) {
  const pct = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  const fill =
    tone === "red"
      ? "bg-red-500/85"
      : tone === "emerald"
        ? "bg-emerald-400/80"
        : "bg-amber-400/85";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
      <div className={cn("h-full transition-[width] duration-300", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

function SectionHeading({ label, meta }: { label: string; meta?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-2">
      <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-fg-muted">{label}</h3>
      {meta ? <span className="font-mono text-[10px] text-fg-subtle">{meta}</span> : null}
    </div>
  );
}

export function CommandDeck() {
  const world = useGame((s) => s.world);
  const p4 = useGame((s) => s.p4);
  const gates = useGame((s) => s.gates);
  const inbox = useGame((s) => s.inbox);
  const cases = useGame((s) => s.cases);
  const edicts = useGame((s) => s.edicts);
  const trades = useGame((s) => s.trades);
  const household = useGame((s) => s.household);
  const children = useGame((s) => s.children);
  const stalkers = useGame((s) => s.stalkers);
  const finds = useGame((s) => s.finds);
  const radio = useGame((s) => s.radio);
  const radioFreq = useGame((s) => s.radioFreq);
  const chronicle = useGame((s) => s.chronicle);
  const events = useGame((s) => s.events);
  const personalVault = useGame((s) => s.personalVault);
  const factionVault = useGame((s) => s.factionVault);
  const films = useGame((s) => s.films);
  const tonightFilm = useGame((s) => s.tonightFilm);
  const lastInterrupt = useGame((s) => s.log.at(-1)?.footer?.interrupt ?? "normal");

  const closePlatform = useGame((s) => s.closePlatform);
  const answerMessage = useGame((s) => s.answerMessage);
  const setPolicy = useGame((s) => s.setPolicy);
  const chooseEvening = useGame((s) => s.chooseEvening);
  const setRadioFreq = useGame((s) => s.setRadioFreq);
  const setTonightFilm = useGame((s) => s.setTonightFilm);
  const advanceHours = useGame((s) => s.advanceHours);
  const advanceUntil = useGame((s) => s.advanceUntil);
  const applyAdvance = useGame((s) => s.applyAdvance);
  const setPanel = useGame((s) => s.setPanel);

  const [tab, setTab] = useState<ConsoleTab>("command");
  const [archiveSub, setArchiveSub] = useState<ArchiveSub>("lore");
  const [loreCategory, setLoreCategory] = useState<LoreCategoryFilter>("All");
  const [deskSearch, setDeskSearch] = useState("");
  const [activeLegacyDesk, setActiveLegacyDesk] = useState<string | null>(null);
  const [castSearch, setCastSearch] = useState("");

  const openInbox = useMemo(() => inbox.filter((m) => m.status === "open"), [inbox]);
  const openTrades = useMemo(() => trades.filter((t) => t.status === "open"), [trades]);
  const activeEdicts = useMemo(() => edicts.filter((e) => e.status === "active"), [edicts]);
  const pendingCount = openInbox.length + openTrades.length;

  const roster = useMemo(() => {
    const all = castNow(p4, world.dayIndex, world.clock.time);
    const q = castSearch.trim().toLowerCase();
    if (!q) return all.slice(0, 12);
    return all.filter(
      (r) => r.name.toLowerCase().includes(q) || r.place.toLowerCase().includes(q) || r.activity.toLowerCase().includes(q),
    );
  }, [p4, world.dayIndex, world.clock.time, castSearch]);

  const filteredDesks = useMemo(() => {
    const q = deskSearch.trim().toLowerCase();
    if (!q) return PANEL_REGISTRY;
    return PANEL_REGISTRY.filter(
      (p) =>
        p.id.includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.wing.toLowerCase().includes(q),
    );
  }, [deskSearch]);

  const activeLegacyPanel = activeLegacyDesk ? PANEL_BY_ID[activeLegacyDesk] : undefined;

  const waterRatio = world.water.capacity > 0 ? world.water.stock / world.water.capacity : 1;
  const foodRatio = world.food.capacity > 0 ? world.food.stock / world.food.capacity : 1;
  const energyRatio = world.energy.capacity > 0 ? world.energy.stock / world.energy.capacity : 1;

  const alertTone =
    p4.crisis?.active || lastInterrupt === "emergency" || lastInterrupt === "critical"
      ? "border-red-500/70 bg-red-950/70 text-red-200"
      : lastInterrupt === "important"
        ? "border-amber-400/60 bg-amber-950/60 text-amber-200"
        : "border-line-strong bg-bg text-fg-muted";

  const alertLabel = p4.crisis?.active
    ? `CRISIS · ${p4.crisis.title}`
    : lastInterrupt === "normal"
      ? "STANDBY"
      : lastInterrupt.toUpperCase();

  const sendCommand = (text: string) => {
    void submitAction(text);
    closePlatform();
  };

  const tabs: { id: ConsoleTab; label: string; icon: typeof Terminal; badge?: number }[] = [
    { id: "command", label: "Command", icon: Terminal },
    { id: "inbox", label: "Inbox", icon: Inbox, badge: pendingCount || undefined },
    { id: "house", label: "House", icon: Users },
    { id: "ops", label: "Ops", icon: Shield },
    { id: "archive", label: "Archive", icon: Archive },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-elevated text-fg">
      {/* Fixed Digital Console Header & Vital Strip */}
      <header className="shrink-0 border-b border-line bg-bg px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2">
          <span className="size-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(240,180,41,0.7)]" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-fg">
              Command Console
            </p>
            <p className="truncate font-mono text-[10px] tabular-nums text-fg-subtle">
              {world.clock.weekday} · {world.clock.time} · {world.clock.floor}
            </p>
          </div>
          <span className={cn("shrink-0 rounded border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]", alertTone)}>
            {alertLabel}
          </span>
          <button
            type="button"
            onClick={closePlatform}
            className="inline-flex size-8 items-center justify-center rounded-md text-fg-subtle hover:bg-bg-subtle hover:text-fg lg:hidden"
            aria-label="Close console"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* 4 Vital Digital Readouts */}
        <div className="mt-2.5 grid grid-cols-4 gap-1.5 font-mono tabular-nums">
          <div className={cn("rounded border px-2 py-1", waterRatio < 0.35 ? "border-red-500/50 bg-red-950/30" : "border-line bg-bg-elevated")}>
            <p className="text-[8px] uppercase tracking-[0.16em] text-fg-subtle">Water</p>
            <p className="text-xs font-medium text-fg">{Math.round(world.water.stock).toLocaleString()}</p>
          </div>
          <div className={cn("rounded border px-2 py-1", foodRatio < 0.35 ? "border-red-500/50 bg-red-950/30" : "border-line bg-bg-elevated")}>
            <p className="text-[8px] uppercase tracking-[0.16em] text-fg-subtle">Food</p>
            <p className="text-xs font-medium text-fg">{Math.round(world.food.stock).toLocaleString()}</p>
          </div>
          <div className={cn("rounded border px-2 py-1", energyRatio < 0.35 ? "border-red-500/50 bg-red-950/30" : "border-line bg-bg-elevated")}>
            <p className="text-[8px] uppercase tracking-[0.16em] text-fg-subtle">Energy</p>
            <p className="text-xs font-medium text-fg">{Math.round(world.energy.stock).toLocaleString()}</p>
          </div>
          <div className="rounded border border-line bg-bg-elevated px-2 py-1">
            <p className="text-[8px] uppercase tracking-[0.16em] text-fg-subtle">Marks</p>
            <p className="text-xs font-medium text-amber-300">{Math.round(world.treasury.marks).toLocaleString()}</p>
          </div>
        </div>

        {/* 5 Clean Main Tabs */}
        <nav className="mt-2.5 grid grid-cols-5 gap-1" aria-label="Console sections">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  if (t.id !== "archive") setActiveLegacyDesk(null);
                }}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-0.5 rounded-md border py-1.5 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors",
                  active
                    ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                    : "border-transparent text-fg-muted hover:bg-bg-subtle/60 hover:text-fg",
                )}
              >
                <Icon className="size-3.5" />
                <span>{t.label}</span>
                {t.badge ? (
                  <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-[8px] font-semibold leading-4 text-accent-fg">
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Scrollable Console Body */}
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-5 p-3 sm:p-4">
          {/* TAB 1: COMMAND */}
          {tab === "command" ? (
            <>
              {p4.crisis?.active ? (
                <section className="rounded-lg border border-red-500/60 bg-red-950/35 p-3">
                  <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-red-300">Active Crisis</p>
                  <p className="mt-1 font-display text-lg text-fg">{p4.crisis.title}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted">
                    Severity: {p4.crisis.severity} · Deadline: {p4.crisis.deadlineHours}h
                  </p>
                  <button
                    type="button"
                    onClick={() => sendCommand(`Address the active crisis: ${p4.crisis?.title ?? "emergency"}`)}
                    className="mt-3 rounded border border-red-400/60 bg-red-950/70 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-red-200 hover:bg-red-900/60"
                  >
                    Take Command
                  </button>
                </section>
              ) : null}

              {/* Four Gate Monitors */}
              <section>
                <SectionHeading label="Perimeter Gates" meta="Live visual feed" />
                <div className="grid grid-cols-2 gap-2">
                  {gates.map((g) => {
                    const vState = gateVisualState(g.visual);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setTab("ops")}
                        className="group relative overflow-hidden rounded-lg border border-line bg-bg text-left transition-colors hover:border-line-strong"
                      >
                        <div className="relative h-20 w-full overflow-hidden">
                          <img
                            src={GATE_PAINTINGS[g.id] ?? `/art/v45/gate-${g.id}-${vState}.svg`}
                            alt={g.name}
                            className={cn(
                              "h-full w-full object-cover transition-transform duration-300 group-hover:scale-105",
                              GATE_TONE[vState],
                            )}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/20 to-transparent" />
                          <span
                            className={cn(
                              "absolute right-1.5 top-1.5 rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]",
                              GATE_BADGE[vState],
                            )}
                          >
                            {vState}
                          </span>
                        </div>
                        <div className="px-2 py-1.5">
                          <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg">
                            {g.name}
                          </p>
                          <p className="truncate text-[10px] text-fg-subtle">{g.threat || g.condition}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Three Classes Readout */}
              <section>
                <SectionHeading label="Three Classes" meta={`${world.population.known.toLocaleString()} known`} />
                <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums">
                  <div className="rounded-md border border-line bg-bg px-2.5 py-2">
                    <p className="text-[8px] uppercase tracking-[0.14em] text-amber-300/90">House</p>
                    <p className="mt-0.5 text-sm font-medium text-fg">{world.population.house.toLocaleString()}</p>
                    <p className="text-[9px] text-fg-subtle">{world.population.redClaws} Mark IV</p>
                  </div>
                  <div className="rounded-md border border-line bg-bg px-2.5 py-2">
                    <p className="text-[8px] uppercase tracking-[0.14em] text-sky-300/90">Commoners</p>
                    <p className="mt-0.5 text-sm font-medium text-fg">{world.population.soldiers.toLocaleString()}</p>
                    <p className="text-[9px] text-fg-subtle">Garrison &amp; rail</p>
                  </div>
                  <div className="rounded-md border border-line bg-bg px-2.5 py-2">
                    <p className="text-[8px] uppercase tracking-[0.14em] text-fg-muted">Bound Labor</p>
                    <p className="mt-0.5 text-sm font-medium text-fg">{world.population.bound.toLocaleString()}</p>
                    <p className="text-[9px] text-fg-subtle">Works &amp; vaults</p>
                  </div>
                </div>
              </section>

              {/* Weekly Rhythm Bar */}
              <section>
                <SectionHeading label="Weekly Rhythm" meta={world.clock.weekday} />
                {(() => {
                  const activeDay =
                    WEEKLY_RHYTHM.find((d) =>
                      world.clock.weekday.toLowerCase().includes(d.day.toLowerCase()),
                    ) ?? WEEKLY_RHYTHM[0];
                  return (
                    <div className="rounded-lg border border-line bg-bg p-2.5">
                      <div className="grid grid-cols-5 gap-1 font-mono text-[9px] uppercase">
                        {WEEKLY_RHYTHM.map((d) => {
                          const isToday = d.day === activeDay.day;
                          return (
                            <div
                              key={d.day}
                              className={cn(
                                "rounded border py-1 text-center tracking-[0.08em]",
                                isToday
                                  ? "border-amber-400/70 bg-amber-950/45 text-amber-200"
                                  : "border-line/70 bg-bg-elevated/60 text-fg-subtle",
                              )}
                            >
                              {d.short}
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg">
                            {activeDay.rite}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-snug text-fg-subtle">{activeDay.detail}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => sendCommand(activeDay.promptHook)}
                          className="shrink-0 rounded border border-amber-400/50 bg-bg-subtle px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-amber-200 hover:border-amber-400"
                        >
                          Convene
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* Core Indices */}
              <section>
                <SectionHeading label="City Indices" meta="0 – 10 scale" />
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(world.indices).slice(0, 9).map(([key, val]) => {
                    const n = typeof val === "number" ? val : 0;
                    const tone =
                      key === "Fear"
                        ? n >= 7
                          ? "red"
                          : "amber"
                        : n <= 3
                          ? "red"
                          : n >= 7
                            ? "emerald"
                            : "amber";
                    return (
                      <div key={key} className="rounded-md border border-line bg-bg p-2">
                        <div className="mb-1 flex items-baseline justify-between gap-1 font-mono">
                          <span className="truncate text-[9px] uppercase tracking-[0.12em] text-fg-subtle">{key}</span>
                          <span className="text-xs font-medium tabular-nums text-fg">{n}</span>
                        </div>
                        <MeterBar value={n} max={10} tone={tone} />
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Time Advance Control */}
              <section>
                <SectionHeading label="Time Control" meta={world.clock.date} />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => { advanceHours(1); void flushSave(); }}
                    className="inline-flex min-h-8 items-center gap-1 rounded border border-line-strong bg-bg px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-fg hover:border-amber-400/60"
                  >
                    <Clock className="size-3" /> +1h
                  </button>
                  <button
                    type="button"
                    onClick={() => { advanceHours(4); void flushSave(); }}
                    className="inline-flex min-h-8 items-center gap-1 rounded border border-line-strong bg-bg px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-fg hover:border-amber-400/60"
                  >
                    +4h
                  </button>
                  <button
                    type="button"
                    onClick={() => { advanceUntil("next-item"); void flushSave(); }}
                    className="min-h-8 rounded border border-line-strong bg-bg px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-fg hover:border-amber-400/60"
                  >
                    Next Event
                  </button>
                  <button
                    type="button"
                    onClick={() => { advanceUntil("marketday"); void flushSave(); }}
                    className="min-h-8 rounded border border-line-strong bg-bg px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-fg hover:border-amber-400/60"
                  >
                    Marketday
                  </button>
                  <button
                    type="button"
                    onClick={() => { applyAdvance(1); void flushSave(); }}
                    className="min-h-8 rounded border border-amber-400/40 bg-bg px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-amber-200 hover:border-amber-400"
                  >
                    +1 Day
                  </button>
                </div>
              </section>

              {/* Quick Pending Decisions */}
              <section>
                <SectionHeading label="Awaiting Decision" meta={`${pendingCount} open`} />
                {pendingCount === 0 ? (
                  <p className="rounded-md border border-line bg-bg px-3 py-2.5 text-xs text-fg-subtle">
                    All dispatches and trade offers are currently cleared.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {openInbox.slice(0, 3).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTab("inbox")}
                        className="block w-full rounded-md border border-line bg-bg px-3 py-2 text-left transition-colors hover:border-amber-400/50"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-amber-300">
                          <span className="truncate">{m.from}</span>
                          <span className="shrink-0 text-fg-subtle">{m.time}</span>
                        </div>
                        <p className="mt-1 line-clamp-1 text-xs text-fg-muted">{m.body}</p>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}

          {/* TAB 2: INBOX & ORDERS */}
          {tab === "inbox" ? (
            <>
              <section>
                <SectionHeading label="Open Dispatches" meta={`${openInbox.length} pending`} />
                {openInbox.length === 0 ? (
                  <p className="rounded-md border border-line bg-bg px-3 py-2.5 text-xs text-fg-subtle">No open messages.</p>
                ) : (
                  <div className="space-y-2">
                    {openInbox.map((m) => (
                      <article key={m.id} className="rounded-lg border border-line bg-bg p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-amber-200">
                            {m.from}
                          </p>
                          <span className="font-mono text-[9px] uppercase text-fg-subtle">
                            {m.urgency ?? "normal"} · {m.time}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-fg-subtle">{m.office}</p>
                        <p className="mt-2 text-xs leading-relaxed text-fg">{m.body}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => sendCommand(`Respond to ${m.from} (${m.office}): ${m.body}`)}
                            className="rounded border border-amber-400/50 bg-bg-subtle px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-amber-200 hover:border-amber-400"
                          >
                            Address in Chat
                          </button>
                          <button
                            type="button"
                            onClick={() => { answerMessage(m.id, { status: "answered" }); void flushSave(); }}
                            className="rounded border border-line-strong px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-fg-muted hover:text-fg"
                          >
                            Mark Handled
                          </button>
                          <button
                            type="button"
                            onClick={() => { answerMessage(m.id, { status: "postponed" }); void flushSave(); }}
                            className="rounded border border-line px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-fg-subtle hover:text-fg"
                          >
                            Defer
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* Resource Policy Directives */}
              <section>
                <SectionHeading label="Resource Policies" meta="Live effect" />
                <div className="space-y-2">
                  {(["water", "food", "energy"] as const).map((key) => {
                    const res = world[key];
                    return (
                      <div key={key} className="rounded-lg border border-line bg-bg p-3">
                        <div className="flex items-baseline justify-between font-mono">
                          <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-fg">{key}</span>
                          <span className="text-[10px] tabular-nums text-fg-subtle">
                            {Math.round(res.stock).toLocaleString()} / {res.capacity.toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {POLICIES.map((pol) => (
                            <button
                              key={pol}
                              type="button"
                              onClick={() => { setPolicy(key, pol); void flushSave(); }}
                              className={cn(
                                "rounded border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em]",
                                res.policy === pol
                                  ? "border-amber-400/70 bg-amber-950/50 text-amber-200"
                                  : "border-line text-fg-subtle hover:text-fg",
                              )}
                            >
                              {pol}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Open Trade Offers */}
              <section>
                <SectionHeading label="Trade Offers" meta={`${openTrades.length} open`} />
                {openTrades.length === 0 ? (
                  <p className="rounded-md border border-line bg-bg px-3 py-2.5 text-xs text-fg-subtle">No open trade offers.</p>
                ) : (
                  <div className="space-y-2">
                    {openTrades.map((t) => (
                      <article key={t.id} className="rounded-lg border border-line bg-bg p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg">{t.faction}</p>
                          <span className="font-mono text-[9px] text-fg-subtle">{t.representative}</span>
                        </div>
                        <p className="mt-1 text-xs text-fg-muted">{t.offered} ↔ {t.wanted}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => sendCommand(`Accept the trade offer from ${t.representative} (${t.faction}): ${t.offered} for ${t.wanted}.`)}
                            className="rounded border border-emerald-500/50 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-emerald-300"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => sendCommand(`Counteroffer ${t.representative} (${t.faction}) regarding ${t.offered} for ${t.wanted}.`)}
                            className="rounded border border-amber-400/50 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-amber-200"
                          >
                            Negotiate
                          </button>
                          <button
                            type="button"
                            onClick={() => sendCommand(`Decline the trade offer from ${t.representative} (${t.faction}).`)}
                            className="rounded border border-line-strong px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted"
                          >
                            Decline
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* Active Cases & Standing Edicts */}
              {cases.length > 0 ? (
                <section>
                  <SectionHeading label="Open Cases" meta={`${cases.length}`} />
                  <div className="space-y-1.5">
                    {cases.slice(0, 6).map((c) => (
                      <div key={c.id} className="rounded-md border border-line bg-bg px-3 py-2">
                        <div className="flex justify-between font-mono text-[10px]">
                          <span className="text-fg">{c.accused}</span>
                          <span className="uppercase text-fg-subtle">{c.status}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-fg-muted">{c.charge}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {activeEdicts.length > 0 ? (
                <section>
                  <SectionHeading label="Standing Edicts" meta={`${activeEdicts.length}`} />
                  <div className="space-y-1.5">
                    {activeEdicts.slice(0, 8).map((e) => (
                      <div key={e.id} className="rounded-md border border-line bg-bg px-3 py-2 text-xs text-fg-muted">
                        {e.text}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          ) : null}

          {/* TAB 3: HOUSE & CAST */}
          {tab === "house" ? (
            <>
              <section>
                <SectionHeading label="Household & Inner Circle" meta="Canon roster" />
                <div className="space-y-2.5">
                  {household.map((h) => (
                      <article key={h.name} className="rounded-lg border border-line bg-bg p-3">
                        <div className="flex gap-3">
                          <CharacterAvatar name={h.name} role={h.title} size="md" className="h-20 w-14" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <h4 className="truncate font-display text-base font-semibold text-fg">{h.name}</h4>
                              <span className="shrink-0 font-mono text-[9px] uppercase text-fg-subtle">{h.mood}</span>
                            </div>
                            <p className="truncate text-[11px] text-fg-muted">{h.title}</p>
                            <div className="mt-2 flex items-center gap-2">
                              <span className="font-mono text-[9px] uppercase text-fg-subtle">Bond</span>
                              <div className="flex-1">
                                <MeterBar value={h.affection} max={10} tone="amber" />
                              </div>
                              <span className="font-mono text-[10px] tabular-nums text-fg-muted">{h.affection}/10</span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-fg-subtle">Tonight: {h.tonight}</p>
                          </div>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => sendCommand(`Seek out ${h.name} and speak with her.`)}
                            className="rounded border border-amber-400/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-amber-200 hover:border-amber-400"
                          >
                            Speak in Chat
                          </button>
                          <button
                            type="button"
                            onClick={() => { chooseEvening(h.name); void flushSave(); }}
                            className={cn(
                              "rounded border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em]",
                              h.chosenEvening
                                ? "border-emerald-500/60 bg-emerald-950/50 text-emerald-300"
                                : "border-line-strong text-fg-muted hover:text-fg",
                            )}
                          >
                            {h.chosenEvening ? "Scheduled Tonight" : "Plan Evening"}
                          </button>
                        </div>
                      </article>
                  ))}
                </div>
              </section>

              {children.length > 0 ? (
                <section>
                  <SectionHeading label="Children & Heirs" meta="Read-only" />
                  <div className="grid grid-cols-2 gap-1.5">
                    {children.map((c) => (
                      <div key={c.id} className="flex items-center gap-2 rounded-md border border-line bg-bg px-2 py-1.5">
                        <CharacterAvatar name={c.name} role="House Red Claw" size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[10px] text-fg">{c.name}</p>
                          <p className="font-mono text-[9px] text-fg-subtle">Age {c.ageYears}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              <section>
                <SectionHeading label="Live Roster Presence" meta={world.clock.time} />
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
                  <input
                    value={castSearch}
                    onChange={(e) => setCastSearch(e.target.value)}
                    placeholder="Filter by name or place..."
                    className="h-8 w-full rounded border border-line bg-bg pl-8 pr-3 text-xs text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong"
                  />
                </div>
                <div className="space-y-1">
                  {roster.map((row) => (
                    <div key={row.name} className="flex items-center justify-between gap-2 rounded border border-line bg-bg px-2 py-1.5 text-[11px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <CharacterAvatar name={row.name} role={row.place} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-fg">{row.name}</p>
                          <p className="truncate text-[10px] text-fg-subtle">{row.place} · {row.activity}</p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase",
                          row.available ? "border-emerald-500/40 text-emerald-300" : "border-amber-400/40 text-amber-200",
                        )}
                      >
                        {availabilityLabel(row)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : null}

          {/* TAB 4: OPS (GATES, SURFACE WATCH, RADIO) */}
          {tab === "ops" ? (
            <>
              <section>
                <SectionHeading label="Four Gates" meta="Tactical status" />
                <div className="space-y-2.5">
                  {gates.map((g) => {
                    const vState = gateVisualState(g.visual);
                    return (
                      <article key={g.id} className="overflow-hidden rounded-lg border border-line bg-bg">
                        <div className="relative h-28 w-full">
                          <img
                            src={GATE_PAINTINGS[g.id] ?? `/art/v45/gate-${g.id}-${vState}.svg`}
                            alt={g.name}
                            className={cn("h-full w-full object-cover", GATE_TONE[vState])}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/25 to-transparent" />
                          <span
                            className={cn(
                              "absolute right-2 top-2 rounded border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]",
                              GATE_BADGE[vState],
                            )}
                          >
                            {vState}
                          </span>
                          <div className="absolute bottom-2 left-3 right-3">
                            <h4 className="font-display text-lg font-semibold text-fg">{g.name}</h4>
                          </div>
                        </div>
                        <div className="space-y-1.5 p-3">
                          <p className="text-xs text-fg-muted">{g.purpose}</p>
                          <div className="grid grid-cols-2 gap-1 font-mono text-[10px] text-fg-subtle">
                            <span>Cmd: {g.commander}</span>
                            <span>Ammo: {g.ammo}</span>
                            <span>Shift: {g.shift}</span>
                            <span>Threat: {g.threat}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => sendCommand(`Inspect the ${g.name} and receive the commander's report.`)}
                            className="mt-1 rounded border border-amber-400/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-amber-200 hover:border-amber-400"
                          >
                            Inspect Gate
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              <section>
                <SectionHeading
                  label="Surface Watch & Relic Pipeline"
                  meta={`${world.surface.weekSorties}/${world.surface.weekLimit} sorties`}
                />
                <div className="rounded-lg border border-line bg-bg p-3 text-xs text-fg-muted">
                  <p>{world.surface.garrison} · {world.surface.cleansing}</p>

                  {/* 4-Stage Relic Recovery Pipeline */}
                  <div className="mt-3 grid grid-cols-4 gap-1">
                    {RELIC_PIPELINE_STAGES.map((stage, idx) => {
                      const stageCount =
                        stage.id === "recovery"
                          ? finds.filter((f) => f.queue === "quarantine").length
                          : stage.id === "cleansing"
                            ? finds.filter((f) => f.queue === "cleansing").length
                            : stage.id === "identification"
                              ? finds.filter((f) => f.queue === "catalogued").length
                              : finds.filter((f) => f.queue === "review" || f.queue === "released" || f.queue === "assigned").length;
                      return (
                        <div
                          key={stage.id}
                          className={cn(
                            "rounded border px-1.5 py-1.5 text-center font-mono",
                            stageCount > 0 ? "border-amber-400/50 bg-amber-950/30" : "border-line bg-bg-elevated/60",
                          )}
                          title={stage.desc}
                        >
                          <p className="text-[8px] text-fg-subtle">{idx + 1}. {stage.label}</p>
                          <p className="mt-0.5 text-xs font-medium tabular-nums text-fg">{stageCount}</p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 space-y-1">
                    {stalkers.slice(0, 8).map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2 border-t border-line pt-1.5 font-mono text-[10px]">
                        <span className="truncate text-fg">{s.name}</span>
                        <span className="shrink-0 uppercase text-fg-subtle">
                          dose {s.dose} · {s.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section>
                <SectionHeading label="Radio Receiver" meta={`${radioFreq.toFixed(1)} MHz`} />
                {(() => {
                  const bulletin = bulletinForFrequency(radioFreq);
                  return bulletin ? (
                    <article className="mb-2.5 rounded-lg border border-amber-400/45 bg-bg p-3">
                      <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase">
                        <span className="text-amber-200">Live Bulletin · {bulletin.frequency.toFixed(1)} MHz</span>
                        <span className={cn("rounded border px-1.5 py-0.5", sourceColor(bulletin.tag))}>
                          {bulletin.tag}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">{bulletin.bulletin}</p>
                      <button
                        type="button"
                        onClick={() => sendCommand(bulletin.promptHook)}
                        className="mt-2 rounded border border-amber-400/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-amber-200 hover:border-amber-400"
                      >
                        Follow Signal
                      </button>
                    </article>
                  ) : null;
                })()}
                <div className="space-y-1.5">
                  {radio.map((station) => {
                    const tuned = Math.abs(station.frequency - radioFreq) < 0.05;
                    return (
                      <button
                        key={station.id}
                        type="button"
                        onClick={() => { setRadioFreq(station.frequency); void flushSave(); }}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left transition-colors",
                          tuned
                            ? "border-amber-400/60 bg-bg-subtle"
                            : "border-line bg-bg hover:border-line-strong",
                        )}
                      >
                        <Radio className={cn("size-3.5 shrink-0", tuned ? "text-amber-300" : "text-fg-subtle")} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2 font-mono text-[10px]">
                            <span className="truncate text-fg">{station.name}</span>
                            <span className="shrink-0 tabular-nums text-amber-300">{station.frequency.toFixed(1)}</span>
                          </div>
                          <p className="truncate text-[10px] text-fg-subtle">{station.nowPlaying}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : null}

          {/* TAB 5: ARCHIVE */}
          {tab === "archive" ? (
            <>
              <div className="flex flex-wrap gap-1 border-b border-line pb-2">
                {(["lore", "chronicle", "events", "vaults", "films", "desks"] as ArchiveSub[]).map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => {
                      setArchiveSub(sub);
                      if (sub !== "desks") setActiveLegacyDesk(null);
                    }}
                    className={cn(
                      "rounded border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em]",
                      archiveSub === sub
                        ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                        : "border-transparent text-fg-muted hover:text-fg",
                    )}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              {archiveSub === "lore" ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1">
                    {(["All", "Mystery", "World", "Faction", "Relic", "Person"] as LoreCategoryFilter[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setLoreCategory(cat)}
                        className={cn(
                          "rounded border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]",
                          loreCategory === cat
                            ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                            : "border-line text-fg-subtle hover:text-fg",
                        )}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {LORE_ATLAS.filter((item) => loreCategory === "All" || item.category === loreCategory).map((item) => (
                      <article key={item.id} className="rounded-lg border border-line bg-bg p-3">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-fg-subtle">
                            {item.category}
                          </span>
                          <div className="flex items-center gap-1 font-mono text-[8px] uppercase">
                            <span className={cn("rounded border px-1.5 py-0.5", statusColor(item.status))}>
                              {item.status.replaceAll("_", " ")}
                            </span>
                            <span className={cn("rounded border px-1.5 py-0.5", sourceColor(item.source))}>
                              {item.source}
                            </span>
                          </div>
                        </div>
                        <h4 className="mt-1 font-display text-base font-semibold text-fg">{item.title}</h4>
                        <p className="mt-1 text-xs leading-relaxed text-fg-muted">{item.summary}</p>
                        <button
                          type="button"
                          onClick={() => sendCommand(item.promptHook)}
                          className="mt-2 rounded border border-amber-400/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-amber-200 hover:border-amber-400"
                        >
                          Investigate
                        </button>
                      </article>
                    ))}
                  </div>
                </div>
              ) : null}

              {archiveSub === "chronicle" ? (
                <div className="space-y-1.5">
                  {[...chronicle].reverse().slice(0, 25).map((entry) => (
                    <div key={entry.id} className="rounded border border-line bg-bg px-3 py-2">
                      <p className="font-mono text-[9px] uppercase text-fg-subtle">{entry.at}</p>
                      <p className="mt-0.5 text-xs text-fg">{entry.line}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {archiveSub === "events" ? (
                <div className="space-y-1.5">
                  {events.slice(0, 20).map((ev) => (
                    <div key={ev.id} className="rounded border border-line bg-bg px-3 py-2">
                      <div className="flex justify-between font-mono text-[9px] uppercase text-fg-subtle">
                        <span>{ev.type}</span>
                        <span>{ev.date} · {ev.time}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-fg">{ev.immediate}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {archiveSub === "vaults" ? (
                <div className="space-y-3">
                  <div>
                    <SectionHeading label="Personal Vault" meta={`${personalVault.length}`} />
                    <div className="space-y-1">
                      {personalVault.map((item) => (
                        <div key={item.id} className="rounded border border-line bg-bg px-3 py-2 text-xs">
                          <p className="text-fg">{item.name} × {item.quantity}</p>
                          <p className="text-[10px] text-fg-subtle">{item.condition} · {item.location}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <SectionHeading label="Faction Vault" meta={`${factionVault.length}`} />
                    <div className="space-y-1">
                      {factionVault.map((item) => (
                        <div key={item.id} className="rounded border border-line bg-bg px-3 py-2 text-xs">
                          <p className="text-fg">{item.name} × {item.quantity}</p>
                          <p className="text-[10px] text-fg-subtle">{item.condition} · {item.location}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}

              {archiveSub === "films" ? (
                <div className="space-y-1.5">
                  {films.map((film) => (
                    <div key={film.id} className="rounded border border-line bg-bg px-3 py-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-xs font-medium text-fg">{film.title}</p>
                        <button
                          type="button"
                          onClick={() => { setTonightFilm(tonightFilm === film.id ? null : film.id); void flushSave(); }}
                          className={cn(
                            "rounded border px-2 py-0.5 font-mono text-[8px] uppercase",
                            tonightFilm === film.id ? "border-amber-400/70 text-amber-200" : "border-line text-fg-subtle",
                          )}
                        >
                          {tonightFilm === film.id ? "Queued" : "Queue"}
                        </button>
                      </div>
                      <p className="mt-0.5 text-[10px] text-fg-subtle">{film.era} · {film.condition}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {archiveSub === "desks" ? (
                activeLegacyPanel ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setActiveLegacyDesk(null)}
                      className="inline-flex items-center gap-1 rounded border border-line-strong px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted hover:text-fg"
                    >
                      <ChevronLeft className="size-3.5" /> All Desks
                    </button>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200">
                      {activeLegacyPanel.id} · {activeLegacyPanel.title}
                    </p>
                    <V45PanelBody panel={activeLegacyPanel} />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-fg-subtle">
                      Specialized legacy records kept out of the main console. Open any desk on demand.
                    </p>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
                      <input
                        value={deskSearch}
                        onChange={(e) => setDeskSearch(e.target.value)}
                        placeholder="Search legacy desks (e.g. Council, 24, Household)..."
                        className="h-8 w-full rounded border border-line bg-bg pl-8 pr-3 text-xs text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {filteredDesks.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setPanel(p.id);
                            setActiveLegacyDesk(p.id);
                          }}
                          className="flex items-center justify-between gap-2 rounded border border-line bg-bg px-3 py-1.5 text-left hover:border-amber-400/50"
                        >
                          <span className="truncate text-xs text-fg">
                            <span className="mr-2 font-mono text-[10px] text-fg-subtle">{p.id}</span>
                            {p.title}
                          </span>
                          <span className="shrink-0 font-mono text-[9px] uppercase text-fg-subtle">{p.wing}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              ) : null}
            </>
          ) : null}
        </div>
      </ScrollArea>
    </div>
  );
}
