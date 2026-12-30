import type { GameSnapshot } from "./types";
import { parseStoredSave, serializeSavePayload } from "./save-validation.mjs";
import { validateExpectedSaveRevision } from "./save-revision.mjs";

const ZUSTAND_KEY = "egunsentia-v45-demo";
const META_KEY = "egunsentia:save-meta:v1";
const LEGACY_KEYS = ["egunsentia:account-save:v1", "egunsentia-v45-demo-account-save"];

interface SaveMeta {
  updatedAt: string;
  revision: number;
}

function readMeta(): SaveMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveMeta>;
    if (typeof parsed?.updatedAt !== "string" || typeof parsed?.revision !== "number") {
      return null;
    }
    return {
      updatedAt: parsed.updatedAt,
      revision: parsed.revision,
    };
  } catch {
    return null;
  }
}

function writeMeta(meta: SaveMeta) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(META_KEY, JSON.stringify(meta));
}

function readSnapshotFromZustand(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ZUSTAND_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: unknown };
    if (parsed && typeof parsed === "object" && parsed.state && typeof parsed.state === "object") {
      return JSON.stringify(parsed.state);
    }
    return raw;
  } catch {
    return null;
  }
}

function migrateAndClearLegacyKeys() {
  if (typeof window === "undefined") return;
  try {
    for (const key of LEGACY_KEYS) {
      const legacyRaw = window.localStorage.getItem(key);
      if (!legacyRaw) continue;
      if (!window.localStorage.getItem(ZUSTAND_KEY)) {
        try {
          const parsed = JSON.parse(legacyRaw) as { payload?: string; updatedAt?: string; revision?: number };
          if (typeof parsed?.payload === "string") {
            const payloadObj = JSON.parse(parsed.payload) as Record<string, unknown>;
            window.localStorage.setItem(ZUSTAND_KEY, JSON.stringify({ state: payloadObj, version: 4 }));
            if (typeof parsed.updatedAt === "string" && typeof parsed.revision === "number") {
              writeMeta({ updatedAt: parsed.updatedAt, revision: parsed.revision });
            }
          }
        } catch {
          /* ignore unreadable legacy entry */
        }
      }
      window.localStorage.removeItem(key);
    }
  } catch {
    /* ignore storage errors */
  }
}

export async function loadSave() {
  migrateAndClearLegacyKeys();
  const meta = readMeta();
  const rawSnapshot = readSnapshotFromZustand();

  if (!rawSnapshot) {
    return {
      ok: true as const,
      payload: null as GameSnapshot | null,
      updatedAt: meta?.updatedAt ?? null,
      revision: meta?.revision ?? 0,
      storage: "ephemeral" as const,
    };
  }

  try {
    const payload = parseStoredSave(rawSnapshot) as unknown as GameSnapshot;
    return {
      ok: true as const,
      payload,
      updatedAt: meta?.updatedAt ?? null,
      revision: meta?.revision ?? 0,
      storage: "ephemeral" as const,
    };
  } catch (err) {
    console.error("[save] corrupt payload", err);
    return { ok: false as const, error: "The stored campaign could not be read." };
  }
}

export async function persistSave(input: {
  data: { payload: GameSnapshot; expectedRevision: number };
}) {
  migrateAndClearLegacyKeys();
  const expectedRevision = validateExpectedSaveRevision(input.data.expectedRevision);
  try {
    // Validate payload integrity without writing a duplicate snapshot blob.
    serializeSavePayload(input.data.payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid campaign save.";
    return { ok: false as const, error: message };
  }

  const currentMeta = readMeta();
  const currentRevision = currentMeta?.revision ?? 0;
  if (currentRevision !== expectedRevision) {
    return {
      ok: false as const,
      conflict: true as const,
      error: "Another tab updated this campaign. Reload to compare the saved copy before choosing which version to keep.",
    };
  }

  const nextRevision = currentRevision + 1;
  try {
    writeMeta({
      updatedAt: new Date().toISOString(),
      revision: nextRevision,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Storage quota exceeded.";
    return { ok: false as const, error: message };
  }

  return {
    ok: true as const,
    revision: nextRevision,
    storage: "ephemeral" as const,
  };
}

export async function clearSave(input: { data: { expectedRevision: number } }) {
  const expectedRevision = validateExpectedSaveRevision(input.data.expectedRevision);
  const currentMeta = readMeta();
  const currentRevision = currentMeta?.revision ?? 0;
  if (currentRevision !== expectedRevision) {
    return {
      ok: false as const,
      conflict: true as const,
      error: "The saved campaign changed before it could be cleared. Reload and compare the current version first.",
    };
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(META_KEY);
      for (const key of LEGACY_KEYS) {
        window.localStorage.removeItem(key);
      }
    } catch {
      return { ok: false as const, error: "Could not clear the saved campaign." };
    }
  }
  return { ok: true as const, revision: 0 };
}
