import { useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitAction } from "@/lib/game/play";
import { playSfx } from "@/lib/game/sound";
import { useGame } from "@/lib/game/store";
import { cn } from "@/lib/utils";

const TONES: { id: "concise" | "rich" | "tactical"; label: string }[] = [
  { id: "concise", label: "Concise" },
  { id: "rich", label: "Rich" },
  { id: "tactical", label: "Tactical" },
];

const FOCUSES: { id: "auto" | "dialogue" | "politics" | "field" | "crisis"; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "dialogue", label: "Dialogue" },
  { id: "politics", label: "Politics" },
  { id: "field", label: "Field" },
  { id: "crisis", label: "Crisis" },
];

export function ActionBar() {
  const [value, setValue] = useState("");
  const busy = useGame((s) => s.busy);
  const failedAction = useGame((s) => s.failedAction);
  const narrativeTone = useGame((s) => s.narrativeTone);
  const sceneFocus = useGame((s) => s.sceneFocus);
  const setNarrativeTone = useGame((s) => s.setNarrativeTone);
  const setSceneFocus = useGame((s) => s.setSceneFocus);

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setValue("");
    playSfx("click");
    await submitAction(t);
  };

  return (
    <div className="border-t border-line bg-bg-elevated/92 px-4 py-2.5 sm:px-6">
      {failedAction ? (
        <button
          type="button"
          className="mb-2 min-h-9 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-soft"
          onClick={() => void submitAction(failedAction, { retry: true })}
        >
          Retry last action
        </button>
      ) : null}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 font-mono text-[9px] uppercase tracking-[0.12em]">
        <div className="flex items-center gap-1">
          <span className="mr-1 text-fg-subtle">Tone</span>
          {TONES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setNarrativeTone(t.id)}
              className={cn(
                "rounded border px-2 py-0.5 transition-colors",
                narrativeTone === t.id
                  ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                  : "border-transparent text-fg-subtle hover:text-fg",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-fg-subtle">Focus</span>
          {FOCUSES.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSceneFocus(f.id)}
              className={cn(
                "rounded border px-2 py-0.5 transition-colors",
                sceneFocus === f.id
                  ? "border-amber-400/60 bg-bg-subtle text-amber-200"
                  : "border-transparent text-fg-subtle hover:text-fg",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(value);
        }}
      >
        <label className="sr-only" htmlFor="fist-action">
          What does the Fist do
        </label>
        <textarea
          id="fist-action"
          dir="auto"
          rows={2}
          value={value}
          disabled={busy}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(value);
            }
          }}
          placeholder="Speak, move, command — the Fist decides."
          className="min-h-12 w-full resize-none rounded-[14px] bg-bg-subtle px-4 py-3 text-[15px] text-fg outline-none shadow-[var(--shadow-border)] placeholder:text-fg-subtle focus:shadow-[var(--shadow-border-hover)] disabled:opacity-60"
        />
        <Button type="submit" size="icon" disabled={busy || !value.trim()} aria-label="Send action" className="shrink-0">
          <ArrowUp className="size-4" />
        </Button>
      </form>
    </div>
  );
}
