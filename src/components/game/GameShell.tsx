import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileText, Upload } from "lucide-react";
import { ActionBar } from "./ActionBar";
import { AndroidNav, type MobileTab } from "./AndroidNav";
import { CastPanel } from "./CastPanel";
import { ClawMark } from "./ClawMark";
import { InstallSheet } from "./InstallSheet";
import { LedgerPanel } from "./LedgerPanel";
import { PlatformDock } from "./PlatformDock";
import { SceneView } from "./SceneView";
import { TitleScreen } from "./TitleScreen";
import { GameToasts } from "./Toasts";
import { APP_NAME, useAndroidApp } from "@/lib/game/android";
import { parseChatArchiveFull, serializeChatArchive, type ParsedChatArchive } from "@/lib/game/chat-archive";
import { grokStatus } from "@/lib/game/voice";
import { migrateLegacySave, useGame } from "@/lib/game/store";
import { loadSave } from "@/lib/game/save";
import { receiptPersistenceFromStorage } from "@/lib/game/receipt-persistence.mjs";
import { blockRemoteSaves, flushSave, markRemoteSaveBaseline, resumeRemoteSaves } from "@/lib/game/play";
import { hallBackgroundForLocation } from "@/lib/game/portraits";
import { attachSnapshotAutosave } from "@/lib/game/save-autosave";
import { attachSaveLifecycle } from "@/lib/game/save-lifecycle";
import { SaveConflictBanner, type SaveConflict } from "./SaveConflictBanner";
import { isAudioUnlocked, playSfx, setAmbient, setMasterGain, unlockAudio } from "@/lib/game/sound";
import { cn } from "@/lib/utils";
import type { DockTab } from "@/lib/game/types";

const TABS: { id: DockTab; label: string }[] = [
  { id: "platform", label: "Platform" },
  { id: "cast", label: "Cast" },
  { id: "threads", label: "Ledger" },
];

function readLocalSaveMeta() {
  try {
    const raw = localStorage.getItem("egunsentia-v45-demo");
    if (!raw) return { remoteRevision: null as number | null };
    const parsed = JSON.parse(raw) as { state?: { remoteRevision?: number | null } };
    const revision = parsed.state?.remoteRevision;
    return {
      remoteRevision: typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0
        ? revision
        : null,
    };
  } catch {
    return { remoteRevision: null as number | null };
  }
}

export function GameShell() {
  const android = useAndroidApp();
  const view = useGame((s) => s.view);
  const dock = useGame((s) => s.dock);
  const setDock = useGame((s) => s.setDock);
  const world = useGame((s) => s.world);
  const platformOpen = useGame((s) => s.platformOpen);
  const muted = useGame((s) => s.muted);
  const volume = useGame((s) => s.volume);
  const interrupt = useGame((s) => s.log.at(-1)?.footer?.interrupt ?? "normal");
  const [mobileTab, setMobileTab] = useState<MobileTab>("hall");
  const [installOpen, setInstallOpen] = useState(false);
  const [grokLinked, setGrokLinked] = useState<boolean | null>(null);
  const [hasServerSave, setHasServerSave] = useState(false);
  const [saveConflict, setSaveConflict] = useState<SaveConflict | null>(null);
  const [ready, setReady] = useState(false);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [pendingArchive, setPendingArchive] = useState<ParsedChatArchive | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const chatMenuRef = useRef<HTMLDivElement>(null);
  const archiveInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!chatMenuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (chatMenuRef.current && !chatMenuRef.current.contains(e.target as Node)) {
        setChatMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setChatMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [chatMenuOpen]);

  const handleDownloadChatTxt = () => {
    const state = useGame.getState();
    const content = serializeChatArchive(state.log, state.snapshot());
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `egunsentia-chat-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setChatMenuOpen(false);
    setArchiveError(null);
    useGame.getState().setNotice("Full chat and campaign state exported as TXT.");
  };

  const handleArchiveFile = async (file: File) => {
    setChatMenuOpen(false);
    try {
      const parsed = parseChatArchiveFull(await file.text());
      setPendingArchive(parsed);
      setArchiveError(null);
    } catch (error) {
      setPendingArchive(null);
      setArchiveError(error instanceof Error ? error.message : "The chat TXT archive could not be read.");
    } finally {
      if (archiveInputRef.current) archiveInputRef.current.value = "";
    }
  };

  const handleConfirmArchiveRestore = () => {
    if (!pendingArchive) return;
    const store = useGame.getState();
    if (pendingArchive.snapshot) {
      store.loadSnapshot({ ...pendingArchive.snapshot, log: pendingArchive.log, view: "play" });
      store.setNotice(`Restored full campaign and ${pendingArchive.log.length} messages.`);
    } else {
      store.replaceChatLog(pendingArchive.log);
      store.setNotice(`Restored ${pendingArchive.log.length} archived messages.`);
    }
    setPendingArchive(null);
    setArchiveError(null);
    void flushSave();
  };

  useEffect(() => {
    migrateLegacySave();
    const localMeta = readLocalSaveMeta();
    const result = Promise.resolve(useGame.persist.rehydrate());
    void result.then(async () => {
      const localState = useGame.getState();
      const localHasProgress = localState.log.length > 1 || localState.turnCount > 0;
      useGame.getState().setHydrated();
      try {
        const remote = await loadSave();
        if (remote.ok && remote.payload) {
          const sameCampaign = JSON.stringify(localState.snapshot()) === JSON.stringify(remote.payload);
          const hasKnownBase = localMeta.remoteRevision !== null;
          const baseMatchesRemote = hasKnownBase && localMeta.remoteRevision === remote.revision;
          if (localHasProgress && !sameCampaign && !baseMatchesRemote) {
            // An unknown/older local base may contain offline progress. Never silently overwrite either copy.
            markRemoteSaveBaseline(remote.payload, remote.storage);
            blockRemoteSaves();
            useGame.getState().setNotice("A different account campaign exists. Choose which copy to keep.");
            setSaveConflict({ payload: remote.payload, revision: remote.revision, updatedAt: remote.updatedAt, storage: remote.storage });
            setHasServerSave(true);
          } else if (localHasProgress && !sameCampaign && baseMatchesRemote) {
            // Local changes are based on the current account revision, so a conditional write is safe.
            markRemoteSaveBaseline(remote.payload, remote.storage);
            useGame.getState().setRemoteRevision(remote.revision);
            setHasServerSave(true);
            void flushSave();
          } else {
            // Restore the saved view too: reopening the site should resume the live campaign, not replay the title screen.
            useGame.getState().loadSnapshot(remote.payload);
            useGame.getState().setReceiptPersistence(receiptPersistenceFromStorage(remote.payload.p4?.lastReceipt, remote.storage));
            markRemoteSaveBaseline(useGame.getState().snapshot(), remote.storage);
            useGame.getState().setRemoteRevision(remote.revision);
            useGame.getState().setSavedAt(Date.now());
            setHasServerSave(true);
          }
        } else if (remote.ok && localHasProgress) {
          if (localMeta.remoteRevision !== null && localMeta.remoteRevision > 0) {
            // The account row disappeared after this device synced; retain local data and fail closed.
            markRemoteSaveBaseline(null, remote.storage);
            blockRemoteSaves();
            useGame.getState().setNotice("The account campaign is missing, but this device still has a saved copy. Export it before continuing.");
            setHasServerSave(true);
          } else {
            markRemoteSaveBaseline(null, remote.storage);
            useGame.getState().setRemoteRevision(0);
            setHasServerSave(false);
            void flushSave();
          }
        } else if (remote.ok) {
          // No account row exists yet. Do not mark the local seed snapshot as
          // remotely committed; the first real campaign mutation will insert it.
          markRemoteSaveBaseline(null, remote.storage);
          useGame.getState().setRemoteRevision(remote.revision);
          setHasServerSave(false);
        } else {
          // A corrupt or incompatible remote payload must never replace the
          // already-hydrated local campaign or be overwritten by autosave.
          markRemoteSaveBaseline(null);
          blockRemoteSaves();
          useGame.getState().setNotice(
            remote.error || "The account campaign could not be validated. Your device copy remains protected.",
          );
        }
      } catch {
        // The local campaign remains playable when the account save is unavailable.
        useGame.getState().setNotice(
          "The account campaign could not be checked. Your device copy remains available; account sync is pending.",
        );
      }
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!ready) return;
    return attachSnapshotAutosave(
      useGame,
      (state) => state.snapshot(),
      flushSave,
      400,
    );
  }, [ready]);

  useEffect(() => {
    void grokStatus().then((s) => setGrokLinked(s.linked)).catch(() => setGrokLinked(false));
  }, []);

  useEffect(() => {
    if (platformOpen) {
      setMobileTab("platform");
      if (isAudioUnlocked()) playSfx("power");
    }
  }, [platformOpen]);

  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      setMasterGain(volume, muted);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [muted, volume]);

  useEffect(() => {
    setMasterGain(volume, muted);
  }, [muted, volume]);

  useEffect(() => {
    if (muted) {
      setAmbient("off");
      return;
    }
    const loc = world.clock.floor.toLowerCase();
    if (loc.includes("latch") || loc.includes("throat")) setAmbient("latch");
    else if (loc.includes("hall")) setAmbient("hall");
    else setAmbient("chamber");
  }, [world.clock.floor, muted, platformOpen]);

  useEffect(() => {
    let active = true;
    const onSaveConflict = () => {
      blockRemoteSaves();
      useGame.getState().setReceiptPersistence("device-only");
      void (async () => {
        try {
          const remote = await loadSave();
          if (!active) return;
          if (!remote.ok) {
            useGame.getState().setNotice("A save conflict was detected, but the account campaign could not be read. Your device copy remains protected.");
            return;
          }
          setSaveConflict({
            payload: remote.payload,
            revision: remote.revision,
            updatedAt: remote.updatedAt,
            storage: remote.storage,
          });
          setHasServerSave(Boolean(remote.payload));
          useGame.getState().setNotice("Another device changed this campaign. Choose which copy to keep.");
        } catch {
          if (active) {
            useGame.getState().setNotice("A save conflict was detected, but the account campaign is temporarily unavailable. Your device copy remains protected.");
          }
        }
      })();
    };
    window.addEventListener("egunsentia:save-conflict", onSaveConflict);
    return () => {
      active = false;
      window.removeEventListener("egunsentia:save-conflict", onSaveConflict);
    };
  }, []);

  useEffect(() => {
    // Ask the browser to protect the local campaign from routine storage eviction.
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => false);
    // Retry account sync after reconnection and when a suspended tab is reopened.
    return attachSaveLifecycle(window, document, flushSave, () => navigator.onLine);
  }, []);

  useEffect(() => {
    if (interrupt === "critical" || interrupt === "emergency") {
      playSfx("alarm");
      try {
        navigator.vibrate?.([40, 80, 40]);
      } catch {
        /* no haptic */
      }
    }
  }, [interrupt]);

  const hour = Number.parseInt(world.clock.time.slice(0, 2), 10) || 7;
  const night = hour >= 22 || hour < 6;

  const loadAccountCopy = () => {
    if (!saveConflict?.payload) return;
    useGame.getState().loadSnapshot(saveConflict.payload);
    useGame.getState().setReceiptPersistence(receiptPersistenceFromStorage(saveConflict.payload.p4?.lastReceipt, saveConflict.storage));
    markRemoteSaveBaseline(useGame.getState().snapshot(), saveConflict.storage);
    useGame.getState().setRemoteRevision(saveConflict.revision);
    useGame.getState().setSavedAt(Date.now());
    useGame.getState().setNotice("The account campaign is now active on this device.");
    resumeRemoteSaves();
    setSaveConflict(null);
  };

  const keepDeviceCopy = () => {
    if (!saveConflict) return;
    markRemoteSaveBaseline(saveConflict.payload, saveConflict.storage);
    useGame.getState().setRemoteRevision(saveConflict.revision);
    useGame.getState().setNotice("Keeping this device's campaign. Uploading it as the account copy.");
    resumeRemoteSaves();
    setSaveConflict(null);
    void flushSave();
  };

  const onMobileTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (tab !== "hall") {
      setDock(tab);
      if (tab === "platform") useGame.getState().openPlatform();
    } else {
      useGame.getState().closePlatform();
    }
  };

  if (!ready) {
    return (
      <main className="grid min-h-dvh place-items-center bg-bg text-fg">
        <div className="flex flex-col items-center gap-3">
          <ClawMark className="size-10 text-accent" />
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-fg-subtle">{APP_NAME}</p>
        </div>
      </main>
    );
  }

  if (view === "title") {
    return (
      <>
        {saveConflict ? <SaveConflictBanner conflict={saveConflict} onLoadAccount={loadAccountCopy} onKeepLocal={keepDeviceCopy} /> : null}
        <TitleScreen
          android={android}
          grokLinked={grokLinked}
          onInstall={() => setInstallOpen(true)}
          hasServerSave={hasServerSave}
        />
        <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} android={android} />
        {android.notice ? <AppNotice text={android.notice} /> : null}
      </>
    );
  }

  const DockBody =
    dock === "cast" ? CastPanel : dock === "platform" ? PlatformDock : LedgerPanel;
  const showHall = mobileTab === "hall";

  return (
    <div className="flex h-dvh flex-col bg-bg text-fg pt-[env(safe-area-inset-top)]">
      {saveConflict ? <SaveConflictBanner conflict={saveConflict} onLoadAccount={loadAccountCopy} onKeepLocal={keepDeviceCopy} /> : null}
      <header className="relative z-30 flex h-12 shrink-0 items-center gap-3 border-b border-line px-4">
        <ClawMark className="size-4 shrink-0 text-accent" />
        <p className="min-w-0 flex-1 truncate font-mono text-[10px] uppercase tracking-[0.16em] text-fg-subtle">
          {world.clock.weekday} {world.clock.date} · {world.clock.time} · {world.clock.floor}
        </p>
        <nav className="hidden items-center gap-1 lg:flex">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setDock(t.id);
                if (t.id === "platform") useGame.getState().openPlatform();
              }}
              className={cn(
                "rounded-lg px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-[background-color,color] duration-150",
                (t.id === "threads" ? dock === "threads" || dock === "chronicle" : dock === t.id)
                  ? "bg-bg-subtle text-fg"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Single Chat TXT Backup/Restore Menu */}
        <div ref={chatMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setChatMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={chatMenuOpen}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-bg-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted hover:border-amber-400/50 hover:text-fg"
          >
            <FileText className="size-3.5 text-amber-200" />
            <span>Chat TXT</span>
            <ChevronDown className={cn("size-3 transition-transform", chatMenuOpen && "rotate-180")} />
          </button>

          {chatMenuOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-[calc(100%+6px)] z-50 w-56 overflow-hidden rounded-xl border border-line-strong bg-bg-elevated p-1 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleDownloadChatTxt}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-fg hover:bg-bg-subtle"
              >
                <Download className="size-4 shrink-0 text-amber-200" />
                <div>
                  <p className="font-medium">Download Chat (.txt)</p>
                  <p className="text-[10px] text-fg-subtle">Full history &amp; state</p>
                </div>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setChatMenuOpen(false);
                  archiveInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-fg hover:bg-bg-subtle"
              >
                <Upload className="size-4 shrink-0 text-emerald-300" />
                <div>
                  <p className="font-medium">Restore Chat (.txt)</p>
                  <p className="text-[10px] text-fg-subtle">Load previous session</p>
                </div>
              </button>
            </div>
          ) : null}

          <input
            ref={archiveInputRef}
            type="file"
            accept=".txt,text/plain,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleArchiveFile(file);
            }}
          />
        </div>
      </header>

      {archiveError ? (
        <div role="alert" className="flex items-center justify-between gap-3 border-b border-red-500/40 bg-red-950/35 px-4 py-2 text-xs text-red-200">
          <span>{archiveError}</span>
          <button
            type="button"
            onClick={() => setArchiveError(null)}
            className="font-mono text-[10px] uppercase text-red-200/80 hover:text-fg"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {pendingArchive ? (
        <div
          role="alertdialog"
          aria-live="assertive"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/40 bg-bg-subtle px-4 py-2.5 text-xs text-fg"
        >
          <span>
            {pendingArchive.snapshot ? (
              <>Restore full previous session (<strong>{pendingArchive.log.length}</strong> messages + saved world &amp; state)?</>
            ) : (
              <>Restore <strong>{pendingArchive.log.length}</strong> messages from this older archive? Current world state will be kept.</>
            )}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleConfirmArchiveRestore}
              className="rounded-lg bg-accent px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-accent-fg hover:opacity-90"
            >
              Restore Now
            </button>
            <button
              type="button"
              onClick={() => setPendingArchive(null)}
              className="rounded-lg border border-line-strong px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted hover:text-fg"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1">
        {night ? <div className="night-veil pointer-events-none absolute inset-0 z-10" /> : null}
        <section className={cn("flex min-w-0 flex-1 flex-col", !showHall && "hidden lg:flex")}>
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {(() => {
              const hallBg = hallBackgroundForLocation(`${world.clock.floor} ${world.clock.location}`);
              return (
                <>
                  <div
                    className="pointer-events-none absolute inset-0 transition-all duration-700"
                    style={{
                      backgroundImage: `url(${hallBg.src})`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                      opacity: night ? 0.16 : 0.28,
                      filter: night ? "contrast(1.08) brightness(0.78) saturate(0.85)" : "contrast(1.05) saturate(0.92)",
                    }}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_28%,rgba(10,9,8,0.88)_100%)]" />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-bg/75 via-bg/88 to-bg" />
                  <div className="pointer-events-none absolute bottom-2 left-4 z-10 hidden sm:block">
                    <span className="rounded border border-line/70 bg-bg/70 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.18em] text-fg-subtle">
                      {hallBg.label}
                    </span>
                  </div>
                </>
              );
            })()}
            <div className="relative h-full">
              <SceneView />
            </div>
          </div>
          <ActionBar />
        </section>

        <aside className="hidden w-[min(420px,42vw)] shrink-0 border-l border-line lg:block">
          <DockBody />
        </aside>

        <section className={cn("min-h-0 flex-1 lg:hidden", showHall && "hidden")}>
          <DockBody />
        </section>
      </div>

      <AndroidNav tab={mobileTab} onTab={onMobileTab} />
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} android={android} />
      <GameToasts />
      {android.notice ? <AppNotice text={android.notice} /> : null}
    </div>
  );
}

function AppNotice({ text }: { text: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[5.5rem] z-50 flex justify-center px-4 lg:bottom-8">
      <p className="rounded-full bg-bg-elevated px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-fg shadow-[var(--shadow-border)]">
        {text}
      </p>
    </div>
  );
}
