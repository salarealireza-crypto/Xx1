import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardCopy, ClipboardPaste, Pin, RefreshCw, RotateCcw, X } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { applyManualReply, copyTurnPrompt, flushSave, regenerateReply, submitAction } from "@/lib/game/play";
import { portraitFor } from "@/lib/game/portraits";
import { clearSave } from "@/lib/game/save";
import { useGame } from "@/lib/game/store";
import { cn } from "@/lib/utils";
import { CharacterAvatar } from "./CharacterAvatar";
import { CopyButton } from "./CopyButton";

const SPEAKERS: Record<string, string> = {
  Dagmar: "var(--color-spk-dagmar)",
  Adelheid: "var(--color-spk-adelheid)",
  Vera: "var(--color-spk-vera)",
  Elara: "var(--color-spk-elara)",
  Samer: "var(--color-spk-samer)",
  Samuel: "var(--color-spk-samer)",
  Wilhelmina: "var(--color-spk-adelheid)",
  Ansgar: "var(--color-spk-elara)",
  Ilka: "var(--color-spk-vera)",
  Liese: "var(--color-spk-other)",
  Konrad: "var(--color-spk-other)",
  Seraphine: "var(--color-spk-adelheid)",
  Johanna: "var(--color-spk-vera)",
  Dreyer: "var(--color-spk-other)",
  Anton: "var(--color-spk-other)",
  Bohdan: "var(--color-spk-other)",
  Luka: "var(--color-spk-other)",
  Tomas: "var(--color-spk-other)",
  Emmerich: "var(--color-spk-other)",
};

function speakerOf(p: string): { name?: string; color?: string } {
  const after = p.match(/"[^"]+"[,.]?\s+([A-Z][a-zA-Z]+)/);
  const name = after?.[1];
  if (name && SPEAKERS[name]) return { name, color: SPEAKERS[name] };
  if (name) return { name, color: "var(--color-spk-other)" };
  return {};
}

function TypeScene({ text, active }: { text: string; active: boolean }) {
  const reduce =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [n, setN] = useState(active && !reduce ? 0 : text.length);
  useEffect(() => {
    if (!active || reduce) {
      setN(text.length);
      return;
    }
    setN(0);
    const id = window.setInterval(() => {
      setN((v) => {
        if (v >= text.length) {
          window.clearInterval(id);
          return text.length;
        }
        return Math.min(text.length, v + Math.max(3, Math.floor(text.length / 80)));
      });
    }, 16);
    return () => window.clearInterval(id);
  }, [text, active, reduce]);
  const shown = text.slice(0, n);
  const paras = shown.split(/\n\n+/);
  return (
    <button type="button" className="w-full text-left" onClick={() => setN(text.length)}>
      <div className="scene-prose text-[16.5px] leading-[1.65] text-fg sm:text-[17.5px]">
        {paras.map((p, i) => {
          const sp = speakerOf(p);
          const hasPortrait = Boolean(sp.name && portraitFor(sp.name));
          const isDialogue = p.trimStart().startsWith('"') || hasPortrait;
          if (sp.name && isDialogue) {
            return (
              <div key={i} className="my-2 flex items-start gap-2.5">
                <CharacterAvatar
                  name={sp.name}
                  size="sm"
                  className="mt-1 h-8 w-8 shrink-0 rounded-full border-line-strong"
                />
                <p
                  dir="auto"
                  className={cn("min-w-0 flex-1", p.trimStart().startsWith('"') && "italic")}
                  style={sp.color ? { color: sp.color } : undefined}
                >
                  <span className="mr-2 font-mono text-[10px] not-italic uppercase tracking-[0.14em] opacity-75">
                    {sp.name}
                  </span>
                  {p}
                </p>
              </div>
            );
          }
          return (
            <p
              key={i}
              dir="auto"
              className={cn(p.trimStart().startsWith('"') && "pl-3 italic")}
              style={sp.color ? { color: sp.color } : undefined}
            >
              {sp.name ? <span className="mr-2 font-mono text-[10px] not-italic uppercase tracking-[0.14em] opacity-70">{sp.name}</span> : null}
              {p}
            </p>
          );
        })}
      </div>
    </button>
  );
}

export function SceneView() {
  const log = useGame((s) => s.log);
  const busy = useGame((s) => s.busy);
  const streamingText = useGame((s) => s.streamingText);
  const failedAction = useGame((s) => s.failedAction);
  const notice = useGame((s) => s.notice);
  const nightSummary = useGame((s) => s.nightSummary);
  const setSceneVariant = useGame((s) => s.setSceneVariant);
  const addChronicleFact = useGame((s) => s.addChronicleFact);
  const restartChat = useGame((s) => s.restartChat);
  const reset = useGame((s) => s.reset);
  const start = useGame((s) => s.start);
  const endRef = useRef<HTMLDivElement>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});
  const [archiveMessage, setArchiveMessage] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [bridgeMessage, setBridgeMessage] = useState<string | null>(null);
  const [copyingPrompt, setCopyingPrompt] = useState(false);

  const handlePinSceneFact = (turnId: string, sceneText: string) => {
    const clean = sceneText.replace(/\s+/g, " ").trim();
    const firstSentence = clean.match(/^[^.!?]+[.!?]/)?.[0] ?? clean.slice(0, 160);
    const fact = firstSentence.slice(0, 180).trim();
    if (!fact) return;
    addChronicleFact(fact, "canon");
    void flushSave();
    setPinnedIds((prev) => ({ ...prev, [turnId]: true }));
    useGame.getState().setNotice("Pinned scene fact to Ledger.");
  };

  const lastScene = useMemo(() => [...log].reverse().find((t) => t.role === "scene")?.id, [log]);

  const handleRestartChatOnly = () => {
    restartChat();
    void flushSave();
    setConfirmRestart(false);
    setBridgeMessage(null);
    setArchiveMessage("Chat restarted from the opening scene. Campaign state was preserved.");
  };

  const handleFullCampaignReset = async () => {
    const expectedRevision = useGame.getState().remoteRevision ?? 0;
    try {
      await clearSave({ data: { expectedRevision } });
    } catch {
      /* proceed with local reset */
    }
    reset();
    useGame.getState().setRemoteRevision(0);
    start();
    void flushSave();
    setConfirmRestart(false);
    setBridgeMessage(null);
    setArchiveMessage("Full campaign and chat reset to Day 1.");
  };

  const handleCopyPrompt = async () => {
    if (copyingPrompt) return;
    setCopyingPrompt(true);
    setBridgeMessage(null);
    try {
      const result = await copyTurnPrompt();
      if (result.ok) {
        setBridgeMessage(
          result.summaryReminder
            ? "Prompt copied (includes rolling summary reminder for this turn)."
            : "Prompt copied to clipboard. Paste it into any external AI and return the reply.",
        );
      } else {
        setBridgeMessage(result.error);
      }
    } finally {
      setCopyingPrompt(false);
    }
  };

  const handleApplyPaste = () => {
    const result = applyManualReply(pasteText);
    if (!result.ok) {
      setBridgeMessage(result.error);
      return;
    }
    setPasteText("");
    setPasteOpen(false);
    setBridgeMessage("External reply applied to the campaign.");
  };

  const regenerate = async (sceneId: string) => {
    if (busy) return;
    setRegeneratingId(sceneId);
    try {
      await regenerateReply(sceneId);
    } finally {
      setRegeneratingId(null);
    }
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [log.length, busy, streamingText]);

  return (
    <ScrollArea className="h-full">
      <div className="mx-auto flex max-w-2xl flex-col gap-8 px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-fg-subtle">Conversation archive &amp; bridge</p>
            <p className="mt-1 text-xs text-fg-muted">Export chat or use Copy Prompt / Paste Reply for manual play.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              disabled={copyingPrompt}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs text-fg shadow-[var(--shadow-border)] hover:bg-bg-subtle disabled:opacity-50"
              aria-label="Copy Prompt"
            >
              <ClipboardCopy className="size-4" /> {copyingPrompt ? "Copying..." : "Copy Prompt"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPasteOpen((v) => !v);
                setBridgeMessage(null);
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs text-fg shadow-[var(--shadow-border)] hover:bg-bg-subtle"
              aria-label="Paste Reply"
            >
              <ClipboardPaste className="size-4" /> Paste Reply
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmRestart((v) => !v);
              }}
              disabled={busy}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs text-accent-soft shadow-[var(--shadow-border)] hover:bg-bg-subtle disabled:opacity-40"
              aria-label="Restart chat"
            >
              <RotateCcw className="size-3.5" /> Restart Chat
            </button>
          </div>

          {confirmRestart ? (
            <div
              role="alertdialog"
              aria-live="assertive"
              className="mt-2 flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-bg-subtle px-4 py-3 text-xs text-fg"
            >
              <span>Start the chat over from the beginning? Choose whether to clear chat only or reset the full campaign.</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleRestartChatOnly}
                  className="min-h-9 rounded-lg bg-accent px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-accent-fg hover:opacity-90"
                >
                  Restart Chat
                </button>
                <button
                  type="button"
                  onClick={() => void handleFullCampaignReset()}
                  className="min-h-9 rounded-lg border border-accent/60 px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-accent-soft hover:bg-bg"
                >
                  Reset Campaign
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestart(false)}
                  className="min-h-9 rounded-lg px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted shadow-[var(--shadow-border)] hover:text-fg"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {pasteOpen ? (
            <div className="mt-2 w-full rounded-xl border border-line-strong bg-bg-elevated p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">
                  Paste external AI reply (&lt;&lt;&lt;SCENE&gt;&gt;&gt; ... &lt;&lt;&lt;END&gt;&gt;&gt;)
                </p>
                <button
                  type="button"
                  onClick={() => setPasteOpen(false)}
                  className="inline-flex size-7 items-center justify-center rounded-md text-fg-subtle hover:bg-bg-subtle hover:text-fg"
                  aria-label="Close paste drawer"
                >
                  <X className="size-4" />
                </button>
              </div>
              <textarea
                dir="auto"
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={"<<<SCENE>>>\n...\n<<<FOOTER>>>\nTime: HH:MM\n<<<STATE>>>\n{}\n<<<END>>>"}
                className="mt-3 w-full resize-y rounded-lg bg-bg p-3 font-mono text-xs text-fg outline-none shadow-[var(--shadow-border)] placeholder:text-fg-subtle focus:shadow-[var(--shadow-border-hover)]"
              />
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPasteText("");
                    setPasteOpen(false);
                  }}
                  className="min-h-9 rounded-lg px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted shadow-[var(--shadow-border)] hover:text-fg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyPaste}
                  disabled={!pasteText.trim()}
                  className="min-h-9 rounded-lg bg-accent px-4 font-mono text-[10px] uppercase tracking-[0.14em] text-accent-fg hover:opacity-90 disabled:opacity-40"
                >
                  Apply Reply
                </button>
              </div>
            </div>
          ) : null}

          {bridgeMessage ? <p role="status" className="w-full text-xs text-accent-soft">{bridgeMessage}</p> : null}
          {archiveMessage ? <p role="status" className="w-full text-xs text-fg-muted">{archiveMessage}</p> : null}
        </div>

        {log.map((turn, turnIndex) => (
          <article key={turn.id} className="min-w-0">
            {turn.role === "player" ? (
              <div className="ml-auto max-w-[36rem]">
                <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.22em] text-fg-subtle">The Fist</p>
                <p dir="auto" className="rounded-[14px] bg-bg-subtle px-4 py-3 text-[15px] leading-relaxed text-fg shadow-[var(--shadow-border)]">
                  {turn.text}
                </p>
                {turn.failed && failedAction ? (
                  <button
                    type="button"
                    className="mt-2 min-h-10 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-soft"
                    onClick={() => void submitAction(failedAction, { retry: true })}
                  >
                    Retry
                  </button>
                ) : null}
              </div>
            ) : turn.role === "note" ? (
              <p dir="auto" className="font-mono text-[11px] uppercase tracking-[0.18em] text-fg-subtle">{turn.text}</p>
            ) : (
              <div>
                {(() => {
                  const versions = turn.variants?.length ? turn.variants : [turn.text];
                  const activeIndex = Math.max(0, Math.min(versions.length - 1, turn.activeVariant ?? 0));
                  const previousPlayer = log.slice(0, turnIndex).some((entry) => entry.role === "player");
                  return (
                    <>
                      <TypeScene text={versions[activeIndex]} active={turn.id === lastScene} />
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <CopyButton text={versions[activeIndex]} />
                        <button
                          type="button"
                          onClick={() => handlePinSceneFact(turn.id, versions[activeIndex])}
                          className={cn(
                            "inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-mono text-[10px] uppercase tracking-[0.12em] hover:bg-bg-subtle",
                            pinnedIds[turn.id] ? "text-amber-300" : "text-fg-muted",
                          )}
                          aria-label="Pin fact to Ledger"
                        >
                          <Pin className="size-3.5" />
                          {pinnedIds[turn.id] ? "Pinned" : "Pin Fact"}
                        </button>
                        {previousPlayer ? (
                          <>
                            <button type="button" onClick={() => { setSceneVariant(turn.id, activeIndex - 1); void flushSave(); }} disabled={activeIndex <= 0} className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted hover:bg-bg-subtle disabled:opacity-30" aria-label="Previous AI answer">
                              <ChevronLeft className="size-4" /> Previous
                            </button>
                            <span className="min-w-12 text-center font-mono text-[10px] text-fg-subtle">{activeIndex + 1}/{versions.length}</span>
                            <button type="button" onClick={() => { setSceneVariant(turn.id, activeIndex + 1); void flushSave(); }} disabled={activeIndex >= versions.length - 1} className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted hover:bg-bg-subtle disabled:opacity-30" aria-label="Next AI answer">
                              Next <ChevronRight className="size-4" />
                            </button>
                            <button type="button" onClick={() => void regenerate(turn.id)} disabled={busy} className="inline-flex min-h-9 items-center gap-2 rounded-md px-2 font-mono text-[10px] uppercase tracking-[0.12em] text-accent-soft hover:bg-bg-subtle disabled:opacity-40" aria-label="Generate another AI answer">
                              <RefreshCw className={`size-3.5 ${regeneratingId === turn.id ? "animate-spin" : ""}`} />
                              {regeneratingId === turn.id ? "Generating" : "Generate again"}
                            </button>
                          </>
                        ) : null}
                      </div>
                    </>
                  );
                })()}
                {turn.dice?.length ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    {turn.dice.map((d, i) => (
                      <div
                        key={`${d.reason}-${i}`}
                        className="d20-spin flex size-14 items-center justify-center rounded-lg bg-bg-subtle font-mono text-xl text-fg shadow-[var(--shadow-border)]"
                        title={`${d.die} ${d.result}${d.vs ? ` vs ${d.vs}` : ""} · ${d.reason}`}
                      >
                        {d.result}
                      </div>
                    ))}
                  </div>
                ) : null}
                {turn.footer ? (
                  <footer className="mt-6 border-t border-line pt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-fg-subtle">
                    <div>Time {turn.footer.time}</div>
                    <div>Day {turn.footer.day}</div>
                    <div>Floor {turn.footer.floor}</div>
                    <div className={cn(turn.footer.interrupt !== "normal" && "text-accent-soft")}>
                      {turn.footer.prompt}
                    </div>
                  </footer>
                ) : null}
              </div>
            )}
          </article>
        ))}

        {notice ? <p dir="auto" className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent-soft">{notice}</p> : null}

        {nightSummary ? (
          <article className="rounded-[14px] bg-bg-subtle px-4 py-3 text-sm text-fg shadow-[var(--shadow-border)]">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-fg-subtle">Night summary</p>
            <p dir="auto" className="mt-2 leading-relaxed">{nightSummary}</p>
            <CopyButton text={nightSummary} />
          </article>
        ) : null}

        {busy && streamingText ? (
          <article className="min-w-0">
            <div className="scene-prose text-[16.5px] leading-[1.65] text-fg sm:text-[17.5px]">
              {streamingText.split(/\n\n+/).map((p, i) => (
                <p key={i} dir="auto" className={cn(p.trimStart().startsWith('"') && "pl-3 italic")}>
                  {p}
                </p>
              ))}
            </div>
            <p className="shimmer mt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-fg-muted">Streaming from the Hall</p>
          </article>
        ) : busy ? (
          <p className="shimmer font-mono text-[11px] uppercase tracking-[0.22em] text-fg-muted">The Hall is listening</p>
        ) : null}

        <div ref={endRef} />
      </div>
      <style>{`
        .shimmer {
          background: linear-gradient(90deg, var(--color-fg-subtle), var(--color-fg-muted), var(--color-fg-subtle));
          background-size: 200% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: shimmer 1.6s linear infinite;
        }
        @keyframes shimmer {
          from { background-position: 100% 0; }
          to { background-position: -100% 0; }
        }
      `}</style>
    </ScrollArea>
  );
}
