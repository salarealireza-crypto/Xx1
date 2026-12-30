import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Download,
  GitBranch,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { flushSave, submitAction } from "@/lib/game/play";
import { useGame } from "@/lib/game/store";
import type { ChronicleEntry, ThreadItem } from "@/lib/game/types";
import { cn } from "@/lib/utils";

type LedgerTab = "threads" | "chronicle";
type ThreadFilter = "all" | ThreadItem["status"];

const STATUS_OPTIONS: ThreadItem["status"][] = ["active", "watched", "dormant", "resolved"];

function statusTone(status: ThreadItem["status"]): string {
  if (status === "active") return "border-amber-400/50 bg-amber-950/40 text-amber-200";
  if (status === "watched") return "border-sky-400/45 bg-sky-950/35 text-sky-200";
  if (status === "resolved") return "border-emerald-500/40 bg-emerald-950/35 text-emerald-300";
  return "border-line-strong bg-bg text-fg-subtle";
}

function ChronicleRow({
  entry,
  editing,
  draft,
  onStartEdit,
  onDraftChange,
  onSaveEdit,
  onCancelEdit,
  onPin,
  onDelete,
}: {
  entry: ChronicleEntry;
  editing: boolean;
  draft: string;
  onStartEdit: () => void;
  onDraftChange: (v: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onPin: () => void;
  onDelete: () => void;
}) {
  return (
    <li
      className={cn(
        "rounded-lg border bg-bg p-2.5",
        entry.kind === "canon"
          ? "border-amber-400/35"
          : entry.pinned
            ? "border-line-strong"
            : "border-line",
      )}
    >
      {editing ? (
        <div className="space-y-2">
          <textarea
            dir="auto"
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            className="min-h-14 w-full rounded border border-line-strong bg-bg-subtle px-2.5 py-1.5 text-xs text-fg outline-none"
          />
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onSaveEdit}
              className="rounded border border-amber-400/50 bg-amber-950/40 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-amber-200"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded border border-line-strong px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-fg-subtle">
                {entry.at}
              </span>
              {entry.kind === "canon" ? (
                <span className="rounded border border-amber-400/40 bg-amber-950/40 px-1.5 py-0.5 font-mono text-[8px] uppercase text-amber-200">
                  Canon
                </span>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={onPin}
                aria-label={entry.pinned ? "Unpin" : "Pin"}
                className={cn(
                  "rounded p-1 hover:bg-bg-subtle",
                  entry.pinned ? "text-amber-300" : "text-fg-subtle hover:text-fg",
                )}
              >
                <Pin className="size-3" />
              </button>
              <button
                type="button"
                onClick={onStartEdit}
                aria-label="Edit"
                className="rounded p-1 text-fg-subtle hover:bg-bg-subtle hover:text-fg"
              >
                <Pencil className="size-3" />
              </button>
              {entry.pinned ? null : (
                <button
                  type="button"
                  onClick={onDelete}
                  aria-label="Delete"
                  className="rounded p-1 text-fg-subtle hover:bg-bg-subtle hover:text-red-300"
                >
                  <Trash2 className="size-3" />
                </button>
              )}
            </div>
          </div>
          <p dir="auto" className="mt-1 text-xs leading-relaxed text-fg">
            {entry.line}
          </p>
        </>
      )}
    </li>
  );
}

export function LedgerPanel() {
  const dock = useGame((s) => s.dock);
  const threads = useGame((s) => s.threads);
  const chronicle = useGame((s) => s.chronicle);
  const pinChronicle = useGame((s) => s.pinChronicle);
  const editChronicle = useGame((s) => s.editChronicle);
  const deleteChronicle = useGame((s) => s.deleteChronicle);
  const addChronicleFact = useGame((s) => s.addChronicleFact);
  const addThread = useGame((s) => s.addThread);
  const setThreadStatus = useGame((s) => s.setThreadStatus);
  const deleteThread = useGame((s) => s.deleteThread);
  const closePlatform = useGame((s) => s.closePlatform);

  const [tab, setTab] = useState<LedgerTab>(dock === "chronicle" ? "chronicle" : "threads");
  const [threadFilter, setThreadFilter] = useState<ThreadFilter>("all");
  const [showNewThread, setShowNewThread] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSummary, setNewSummary] = useState("");

  const [search, setSearch] = useState("");
  const [showNewFact, setShowNewFact] = useState(false);
  const [newFact, setNewFact] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const activeThreadCount = useMemo(
    () => threads.filter((t) => t.status === "active").length,
    [threads],
  );
  const pinnedCount = useMemo(
    () => chronicle.filter((c) => c.pinned || c.kind === "canon").length,
    [chronicle],
  );

  const visibleThreads = useMemo(() => {
    if (threadFilter === "all") return threads;
    return threads.filter((t) => t.status === threadFilter);
  }, [threads, threadFilter]);

  const query = search.trim().toLowerCase();
  const { canonAndPinned, turns } = useMemo(() => {
    const filtered = query
      ? chronicle.filter(
          (c) => c.line.toLowerCase().includes(query) || c.at.toLowerCase().includes(query),
        )
      : chronicle;
    return {
      canonAndPinned: filtered.filter((c) => c.kind === "canon" || c.pinned),
      turns: filtered.filter((c) => c.kind !== "canon" && !c.pinned),
    };
  }, [chronicle, query]);

  const exportText = () => {
    const body = [
      "EGUNSENTIA V4.5 — LEDGER",
      "",
      "== THREADS ==",
      ...threads.map((t) => `[${t.status.toUpperCase()}] ${t.id} ${t.title} — ${t.summary}`),
      "",
      "== CANON & PINNED ==",
      ...chronicle
        .filter((c) => c.kind === "canon" || c.pinned)
        .map((c) => `${c.at} — ${c.line}`),
      "",
      "== TURNS ==",
      ...chronicle.filter((c) => c.kind !== "canon" && !c.pinned).map((c) => `${c.at} — ${c.line}`),
      "",
    ].join("\n");
    const blob = new Blob([body], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "egunsentia-ledger.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateThread = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addThread(newTitle, newSummary);
    setNewTitle("");
    setNewSummary("");
    setShowNewThread(false);
    void flushSave();
  };

  const handleCreateFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    addChronicleFact(newFact, "canon");
    setNewFact("");
    setShowNewFact(false);
    void flushSave();
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-elevated text-fg">
      <header className="shrink-0 border-b border-line bg-bg px-3 py-2.5 sm:px-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-fg-subtle">
              Story & Memory
            </p>
            <h2 className="font-display text-lg font-semibold leading-tight text-fg">Ledger</h2>
          </div>
          <button
            type="button"
            onClick={exportText}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted hover:border-amber-400/50 hover:text-fg"
          >
            <Download className="size-3" /> Export
          </button>
        </div>

        <nav className="mt-2.5 grid grid-cols-2 gap-1" aria-label="Ledger sections">
          <button
            type="button"
            onClick={() => setTab("threads")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md border py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors",
              tab === "threads"
                ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                : "border-transparent text-fg-muted hover:bg-bg-subtle/60 hover:text-fg",
            )}
          >
            <GitBranch className="size-3" />
            <span>Threads</span>
            <span className="text-[8px] text-fg-subtle">{activeThreadCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("chronicle")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md border py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors",
              tab === "chronicle"
                ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                : "border-transparent text-fg-muted hover:bg-bg-subtle/60 hover:text-fg",
            )}
          >
            <BookOpen className="size-3" />
            <span>Chronicle</span>
            <span className="text-[8px] text-fg-subtle">{pinnedCount}</span>
          </button>
        </nav>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 p-3 sm:p-4">
          {tab === "threads" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap gap-1">
                  {(["all", ...STATUS_OPTIONS] as ThreadFilter[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setThreadFilter(st)}
                      className={cn(
                        "rounded border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]",
                        threadFilter === st
                          ? "border-amber-400/60 bg-bg text-amber-200"
                          : "border-line bg-bg/60 text-fg-subtle hover:text-fg",
                      )}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewThread((v) => !v)}
                  className="inline-flex items-center gap-1 rounded border border-amber-400/50 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-amber-200 hover:bg-amber-950/35"
                >
                  <Plus className="size-2.5" /> New
                </button>
              </div>

              {showNewThread ? (
                <form
                  onSubmit={handleCreateThread}
                  className="space-y-2 rounded-lg border border-amber-400/45 bg-bg p-3"
                >
                  <input
                    dir="auto"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Thread title..."
                    className="h-8 w-full rounded border border-line-strong bg-bg-elevated px-2.5 text-xs text-fg outline-none placeholder:text-fg-subtle"
                  />
                  <textarea
                    dir="auto"
                    rows={2}
                    value={newSummary}
                    onChange={(e) => setNewSummary(e.target.value)}
                    placeholder="Short summary for the narrator..."
                    className="w-full resize-none rounded border border-line bg-bg-elevated px-2.5 py-1.5 text-xs text-fg outline-none placeholder:text-fg-subtle"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      className="rounded border border-amber-400/60 bg-amber-950/45 px-2.5 py-1 font-mono text-[9px] uppercase text-amber-200"
                    >
                      Add Thread
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewThread(false)}
                      className="rounded border border-line-strong px-2.5 py-1 font-mono text-[9px] uppercase text-fg-muted"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}

              {visibleThreads.length === 0 ? (
                <p className="rounded-lg border border-line bg-bg p-4 text-xs text-fg-muted">
                  No threads match this filter.
                </p>
              ) : (
                <div className="space-y-2">
                  {visibleThreads.map((t) => (
                    <article
                      key={t.id}
                      className="rounded-lg border border-line bg-bg p-3 transition-colors hover:border-line-strong"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-fg-subtle">
                          {t.kind} · {t.id}
                        </span>
                        <div className="flex items-center gap-1">
                          <select
                            aria-label={`Status for ${t.title}`}
                            value={t.status}
                            onChange={(e) => {
                              setThreadStatus(t.id, e.target.value as ThreadItem["status"]);
                              void flushSave();
                            }}
                            className={cn(
                              "cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase outline-none",
                              statusTone(t.status),
                            )}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt} className="bg-bg text-fg">
                                {opt}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            aria-label={`Delete ${t.title}`}
                            onClick={() => {
                              deleteThread(t.id);
                              void flushSave();
                            }}
                            className="rounded p-1 text-fg-subtle hover:bg-bg-subtle hover:text-red-300"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                      <h3 dir="auto" className="mt-1 font-display text-base font-semibold text-fg">
                        {t.title}
                      </h3>
                      <p dir="auto" className="mt-1 text-xs leading-relaxed text-fg-muted">
                        {t.summary}
                      </p>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            void submitAction(`Follow up on ${t.title}: ${t.summary}`);
                            closePlatform();
                          }}
                          className="inline-flex items-center gap-1 rounded border border-amber-400/50 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-amber-200 hover:bg-amber-950/35"
                        >
                          Pursue in Hall <ArrowRight className="size-2.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-fg-subtle" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search memory..."
                    className="h-8 w-full rounded border border-line bg-bg pl-7 pr-2.5 text-xs text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewFact((v) => !v)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded border border-amber-400/50 px-2.5 font-mono text-[9px] uppercase tracking-[0.12em] text-amber-200 hover:bg-amber-950/35"
                >
                  <Plus className="size-3" /> Fact
                </button>
              </div>

              {showNewFact ? (
                <form
                  onSubmit={handleCreateFact}
                  className="space-y-2 rounded-lg border border-amber-400/45 bg-bg p-3"
                >
                  <textarea
                    dir="auto"
                    rows={2}
                    value={newFact}
                    onChange={(e) => setNewFact(e.target.value)}
                    placeholder="Record a lasting canon fact sent on every turn..."
                    className="w-full resize-none rounded border border-line bg-bg-elevated px-2.5 py-1.5 text-xs text-fg outline-none placeholder:text-fg-subtle"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      className="rounded border border-amber-400/60 bg-amber-950/45 px-2.5 py-1 font-mono text-[9px] uppercase text-amber-200"
                    >
                      Pin Fact
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewFact(false)}
                      className="rounded border border-line-strong px-2.5 py-1 font-mono text-[9px] uppercase text-fg-muted"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}

              <section className="space-y-2">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-amber-200/90">
                  Canon & Pinned · {canonAndPinned.length}
                </p>
                {canonAndPinned.length === 0 ? (
                  <p className="rounded-lg border border-line bg-bg px-3 py-2.5 text-xs text-fg-muted">
                    Pin important turns or add a Canon fact so the narrator never drops it.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {canonAndPinned.map((c) => (
                      <ChronicleRow
                        key={c.id}
                        entry={c}
                        editing={editingId === c.id}
                        draft={draft}
                        onStartEdit={() => {
                          setEditingId(c.id);
                          setDraft(c.line);
                        }}
                        onDraftChange={setDraft}
                        onSaveEdit={() => {
                          editChronicle(c.id, draft.trim() || c.line);
                          setEditingId(null);
                          void flushSave();
                        }}
                        onCancelEdit={() => setEditingId(null)}
                        onPin={() => {
                          pinChronicle(c.id);
                          void flushSave();
                        }}
                        onDelete={() => {
                          deleteChronicle(c.id);
                          void flushSave();
                        }}
                      />
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2 pt-1">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-fg-subtle">
                  Turn Log · {turns.length}
                </p>
                {turns.length === 0 ? (
                  <p className="rounded-lg border border-line bg-bg px-3 py-2.5 text-xs text-fg-muted">
                    No unpinned turns recorded yet.
                  </p>
                ) : (
                  <ol className="space-y-1.5">
                    {turns.map((c) => (
                      <ChronicleRow
                        key={c.id}
                        entry={c}
                        editing={editingId === c.id}
                        draft={draft}
                        onStartEdit={() => {
                          setEditingId(c.id);
                          setDraft(c.line);
                        }}
                        onDraftChange={setDraft}
                        onSaveEdit={() => {
                          editChronicle(c.id, draft.trim() || c.line);
                          setEditingId(null);
                          void flushSave();
                        }}
                        onCancelEdit={() => setEditingId(null)}
                        onPin={() => {
                          pinChronicle(c.id);
                          void flushSave();
                        }}
                        onDelete={() => {
                          deleteChronicle(c.id);
                          void flushSave();
                        }}
                      />
                    ))}
                  </ol>
                )}
              </section>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
