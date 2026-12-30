import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import express, { type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { validatePlayTurnInput } from "./src/lib/game/gm-validation.mjs";
import { SYSTEM_CORE } from "./src/lib/game/system-core.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
const AI_MODEL = "gemini-helium";

type RawCard = {
  name: string;
  role: string;
  line: number;
  fields: Record<string, string>;
  text: string;
};

type RawSeed = {
  id: string;
  line: number;
  text: string;
};

type Excerpt = {
  title: string;
  start: number;
  end: number;
  text: string;
};

type ChatBeat = { role: "player" | "scene"; text: string };

type TurnMemory = {
  turnCount: number;
  rollingSummary: string;
  pinned: string[];
  canonChanges: string[];
  edicts: string[];
  threads: string[];
};

type TurnStyle = {
  tone: "concise" | "rich" | "tactical";
  focus: "auto" | "dialogue" | "politics" | "field" | "crisis";
};

type ValidatedTurn = {
  action: string;
  history: ChatBeat[];
  state: string;
  memory: TurnMemory;
};

const VALID_TONES = new Set<TurnStyle["tone"]>(["concise", "rich", "tactical"]);
const VALID_FOCUSES = new Set<TurnStyle["focus"]>(["auto", "dialogue", "politics", "field", "crisis"]);

function parseTurnStyle(raw: unknown): TurnStyle {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const tone = typeof obj.tone === "string" && VALID_TONES.has(obj.tone as TurnStyle["tone"])
    ? (obj.tone as TurnStyle["tone"])
    : "rich";
  const focus = typeof obj.focus === "string" && VALID_FOCUSES.has(obj.focus as TurnStyle["focus"])
    ? (obj.focus as TurnStyle["focus"])
    : "auto";
  return { tone, focus };
}

function buildStyleDirective(style: TurnStyle): string {
  const toneRule =
    style.tone === "concise"
      ? "Keep prose tight and crisp (~260–400 words). Prioritize momentum, decisive beats, and direct dialogue."
      : style.tone === "tactical"
        ? "Emphasize operational clarity, distances, headcounts, supplies, leverage, rumors vs verified facts, and concrete risks (~320–500 words)."
        : "Write rich atmospheric prose (~450–750 words) with sensory underground texture, subtext, and physical character blocking.";

  const focusRule =
    style.focus === "dialogue"
      ? "Center the scene on sharp in-character conversation, interruptions, unspoken tension, and distinct personal voices."
      : style.focus === "politics"
        ? "Highlight faction leverage, House stakes, council optics, rumors, and hidden agendas."
        : style.focus === "field"
          ? "Highlight movement, environment, physical inspections, gate/surface hazards, and spatial detail."
          : style.focus === "crisis"
            ? "Maintain taut pacing, urgent choices, escalating pressure, and tangible stakes."
            : "Balance character, setting, and stakes naturally to fit the player's action.";

  return `NARRATIVE DIRECTIVE\nTone (${style.tone}): ${toneRule}\nFocus (${style.focus}): ${focusRule}\n\nNPC CONTINUITY & EMOTIONAL MEMORY\nTrack how prior slights, favors, unkept promises, and recent scenes color each NPC's tone, posture, and trust. Keep knowledge strictly limited to what each person would realistically know (CONFIRMED vs OFFICIAL vs INTEL vs RUMOR). Never flatten characters into generic exposition.`;
}

// Load canon JSONs via fs.readFileSync (server-only, no Vite JSON module assumptions).
const canonDir = path.resolve(__dirname, "src/lib/canon");
const cardsJson = JSON.parse(fs.readFileSync(path.join(canonDir, "cards.json"), "utf8")) as RawCard[];
const seedsJson = JSON.parse(fs.readFileSync(path.join(canonDir, "seeds.json"), "utf8")) as RawSeed[];
const excerptsJson = JSON.parse(
  fs.readFileSync(path.join(canonDir, "excerpts.json"), "utf8"),
) as Record<string, Excerpt>;

const ALIAS: Record<string, string[]> = {
  "world-premise": ["world", "surface", "tunnel", "history", "war", "monster", "egunsentia"],
  "world-timeline": ["year", "timeline", "civil war", "famine", "bombard"],
  factions: ["monarchia", "grotsen", "demos", "survivor", "faction", "dominion"],
  "redclaws-overview": ["red claw", "mark iv", "latch", "armor", "military", "wall"],
  kinship: ["house", "wife", "kin", "succession", "marriage", "dagmar", "adelheid", "vera"],
  "cast-cards": ["elara", "luka", "dagmar", "voice", "know", "npc", "character", "adelheid", "vera"],
  "cast-cards-2": ["rask", "ilona", "tomas", "ludek", "ansgar", "samer", "guard", "ilka", "maren"],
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
  "v41-household": ["wife", "dagmar", "adelheid", "vera", "household", "evening", "liese", "elara", "konrad"],
  "v41-gates": ["gate", "north gate", "east gate", "west gate", "south gate", "wall", "border"],
  "v41-systems": ["vault", "atlas", "radio", "projector", "film", "trade", "relic", "advance", "ceremony"],
  "v41-intel": ["intelligence", "black layer", "elara", "secret", "informant", "investigation"],
};

function retrieveExpandedCanon(query: string): string {
  const q = query.toLowerCase();
  const scored: { key: string; score: number }[] = [];
  for (const [key, words] of Object.entries(ALIAS)) {
    const score = words.reduce((n, w) => n + (q.includes(w) ? 1 : 0), 0);
    if (score) scored.push({ key, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const keys = scored.slice(0, 6).map((s) => s.key);
  for (const required of ["rules-core", "v41-household", "situation"]) {
    if (!keys.includes(required)) keys.push(required);
  }

  const parts: string[] = [];
  let used = 0;
  for (const key of keys) {
    const block = excerptsJson[key];
    if (!block) continue;
    const text = block.text.slice(0, 4800);
    parts.push(`### ${key}\n${text}`);
    used += text.length;
    if (used > 16000) break;
  }

  const named = cardsJson.filter((c) => {
    const tokens = c.name
      .toLowerCase()
      .replace(/[0-9,]/g, " ")
      .split(/\s+/)
      .filter((token) => token.length > 3);
    return tokens.some((token) => q.includes(token));
  });
  for (const c of named.slice(0, 6)) {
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
  for (const s of seedHits.slice(0, 4)) {
    parts.push(s.text);
  }

  return parts.join("\n\n");
}

function buildContextAndPrompt(data: ValidatedTurn, style: TurnStyle = { tone: "rich", focus: "auto" }) {
  const canon = retrieveExpandedCanon(
    `${data.action} ${data.memory.threads.join(" ")} ${data.history.slice(-2).map((h) => h.text).join(" ")}`,
  );
  const shouldMaintainSummary = data.memory.turnCount > 0 && data.memory.turnCount % 6 === 0;
  const summaryReminder = shouldMaintainSummary
    ? `\n\nROLLING SUMMARY MAINTENANCE (TURN ${data.memory.turnCount}):\nUpdate "rollingSummary" in <<<STATE>>> with an accurate 80–120 word factual summary of confirmed events so far (no rumors promoted to canon, no invented player decisions).`
    : "";

  const memoryBlock = [
    `TURN ${data.memory.turnCount}`,
    data.memory.rollingSummary ? `ROLLING SUMMARY\n${data.memory.rollingSummary}` : "",
    data.memory.pinned.length ? `PINNED CHRONICLE\n- ${data.memory.pinned.join("\n- ")}` : "",
    data.memory.canonChanges.length ? `CANON CHANGES\n- ${data.memory.canonChanges.join("\n- ")}` : "",
    data.memory.edicts.length ? `STANDING EDICTS (enforce these)\n- ${data.memory.edicts.join("\n- ")}` : "",
    data.memory.threads.length ? `ACTIVE THREADS\n- ${data.memory.threads.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const styleDirective = buildStyleDirective(style);
  const contextBlock = `CURRENT STATE\n${data.state}\n\nMEMORY\n${memoryBlock.slice(0, 6000)}\n\nRETRIEVED CANON\n${canon}\n\n${styleDirective}\n\nPROSE VARIATION\nAvoid repeating opening phrases, imagery, metaphors, or sentence patterns used in recent turns. Keep narration crisp and varied.${summaryReminder}`;
  const systemInstruction = `${SYSTEM_CORE}\n\n${contextBlock}`;

  const recentTranscript = data.history
    .slice(-10)
    .map((beat) => `${beat.role === "player" ? "PLAYER (Christian Red IV)" : "WORLD-GM"}\n${beat.text.slice(0, 2800)}`)
    .join("\n\n---\n\n");

  const fullPrompt = [
    systemInstruction,
    recentTranscript ? `RECENT TRANSCRIPT\n${recentTranscript}` : "",
    `CURRENT PLAYER ACTION\n${data.action.slice(0, 1600)}`,
    `Respond strictly in the exact <<<SCENE>>> ... <<<FOOTER>>> ... <<<STATE>>> ... <<<END>>> format.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return { systemInstruction, contextBlock, fullPrompt, shouldMaintainSummary };
}

function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || "";
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

// In-memory per-IP rate limiter: 20 requests per 60s.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 20;
const ipBuckets = new Map<string, number[]>();

function allowIp(req: Request): boolean {
  const ip =
    (typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0]?.trim()
      : undefined) ||
    req.socket.remoteAddress ||
    "unknown";
  const now = Date.now();
  const recent = (ipBuckets.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQ) {
    ipBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipBuckets.set(ip, recent);
  return true;
}

function parseClockDefaults(stateJson: string): { time: string; day: string; floor: string } {
  try {
    const s = JSON.parse(stateJson) as {
      clock?: { time?: string; weekday?: string; date?: string; year?: string; floor?: string };
    };
    const c = s.clock ?? {};
    return {
      time: typeof c.time === "string" && c.time ? c.time : "08:00",
      day: [c.weekday, c.date, c.year].filter(Boolean).join(", ") || "Ironday, 20 Ironmonth, 105 AW",
      floor: typeof c.floor === "string" && c.floor ? c.floor : "Floor 6",
    };
  } catch {
    return {
      time: "08:00",
      day: "Ironday, 20 Ironmonth, 105 AW",
      floor: "Floor 6",
    };
  }
}

function repairEnvelope(rawText: string, stateJson: string): string {
  const text = rawText.trim();
  const defaults = parseClockDefaults(stateJson);

  let scene = "";
  let footer = "";
  let stateBlock = "{}";

  const sceneMatch = text.match(/<<<SCENE>>>([\s\S]*?)(?=<<<FOOTER>>>|<<<STATE>>>|<<<END>>>|$)/i);
  const footerMatch = text.match(/<<<FOOTER>>>([\s\S]*?)(?=<<<STATE>>>|<<<END>>>|$)/i);
  const stateMatch = text.match(/<<<STATE>>>([\s\S]*?)(?=<<<END>>>|$)/i);

  if (sceneMatch?.[1]) {
    scene = sceneMatch[1].trim();
  } else {
    scene = text
      .replace(/<<<(?:SCENE|FOOTER|STATE|END)>>>/gi, "")
      .trim();
  }

  if (footerMatch?.[1]) {
    footer = footerMatch[1].trim();
  } else {
    footer = [
      `Time: ${defaults.time}`,
      `Day: ${defaults.day}`,
      `Floor: ${defaults.floor}`,
      `Interrupt: normal`,
      `Prompt: Open the Platform`,
    ].join("\n");
  }

  if (stateMatch?.[1]) {
    const candidate = stateMatch[1]
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    try {
      const parsed = JSON.parse(candidate);
      stateBlock = JSON.stringify(parsed, null, 2);
    } catch {
      const firstBrace = candidate.indexOf("{");
      const lastBrace = candidate.lastIndexOf("}");
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try {
          const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
          stateBlock = JSON.stringify(parsed, null, 2);
        } catch {
          stateBlock = "{}";
        }
      }
    }
  }

  return `<<<SCENE>>>\n${scene}\n<<<FOOTER>>>\n${footer}\n<<<STATE>>>\n${stateBlock}\n<<<END>>>`;
}

function tryRepairJson(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function isTransientError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return /429|resource_exhausted|500|502|503|504|unavailable|timeout|overloaded|fetch failed/.test(msg);
}

function formatApiError(err: unknown): string {
  const msg = String(err instanceof Error ? err.message : err);
  if (/permission_denied|403|api_key_invalid|invalid api key/i.test(msg)) {
    return "The Gemini API key could not be verified. Check your key in Settings > Secrets.";
  }
  if (/resource_exhausted|429/i.test(msg)) {
    return "The archive quota is momentarily exhausted (429). Wait a moment and try again, or check your tier in Settings > Secrets.";
  }
  return "The archive could not complete narration right now. Please try again.";
}

function sseSend(res: Response, event: string, payload: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function buildConversationInput(data: ValidatedTurn) {
  const input: Array<{
    type: "user_input" | "model_output";
    content: Array<{ type: "text"; text: string }>;
  }> = [];
  for (const beat of data.history.slice(-10)) {
    input.push({
      type: beat.role === "player" ? "user_input" : "model_output",
      content: [{ type: "text", text: beat.text.slice(0, 2800) }],
    });
  }
  input.push({
    type: "user_input",
    content: [{ type: "text", text: data.action.slice(0, 1600) }],
  });
  return input;
}

const STRUCTURED_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    scene: { type: "string", description: "Third-person past-tense scene prose only (450-800 words)." },
    footer: {
      type: "object",
      properties: {
        time: { type: "string" },
        day: { type: "string" },
        floor: { type: "string" },
        interrupt: { type: "string", enum: ["normal", "important", "critical", "emergency"] },
        prompt: { type: "string" },
      },
      required: ["time", "day", "floor", "interrupt", "prompt"],
    },
    stateJson: {
      type: "string",
      description: "Valid JSON string encoding only the changed STATE delta fields.",
    },
  },
  required: ["scene", "footer", "stateJson"],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  const statusHandler = (_req: Request, res: Response) => {
    res.json({
      linked: Boolean(getGeminiApiKey()),
      model: AI_MODEL,
    });
  };
  app.get("/api/ai/status", statusHandler);
  app.post("/api/ai/status", statusHandler);

  app.post("/api/ai/build-prompt", (req, res) => {
    try {
      const data = validatePlayTurnInput(req.body) as ValidatedTurn;
      const style = parseTurnStyle(req.body?.style);
      const { fullPrompt, shouldMaintainSummary } = buildContextAndPrompt(data, style);
      res.json({
        ok: true,
        prompt: fullPrompt,
        turnCount: data.memory.turnCount,
        summaryReminder: shouldMaintainSummary,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid turn request.";
      res.status(400).json({ ok: false, error: message });
    }
  });

  app.post("/api/ai/play-turn-stream", async (req, res) => {
    if (!allowIp(req)) {
      res.status(429).json({ ok: false, error: "Too many requests. Please wait a minute and try again." });
      return;
    }

    let data: ValidatedTurn;
    try {
      data = validatePlayTurnInput(req.body) as ValidatedTurn;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid turn request.";
      res.status(400).json({ ok: false, error: message });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: "No GEMINI_API_KEY is configured in Settings > Secrets. You can also use Copy Prompt / Paste Reply for manual play.",
      });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const style = parseTurnStyle(req.body?.style);
    const { systemInstruction } = buildContextAndPrompt(data, style);
    const input = buildConversationInput(data);

    let fullRaw = "";
    let streamedSceneLen = 0;
    let clientClosed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    try {
      const stream = await ai.interactions.create({
        model: AI_MODEL,
        system_instruction: systemInstruction,
        input,
        generation_config: { thinking_level: "low" },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (clientClosed) break;
        if (event.event_type === "step.delta" && event.delta?.type === "text" && event.delta.text) {
          fullRaw += event.delta.text;

          // Emit only the prose inside <<<SCENE>>> before <<<FOOTER>>>/<<<STATE>>>/<<<END>>>.
          const sceneStartMatch = fullRaw.match(/<<<SCENE>>>/i);
          const contentStart = sceneStartMatch
            ? (sceneStartMatch.index ?? 0) + sceneStartMatch[0].length
            : 0;
          const tailRegion = fullRaw.slice(contentStart);
          const boundaryIdx = tailRegion.search(/<<<(?:FOOTER|STATE|END)>>>/i);
          const sceneSlice = (boundaryIdx >= 0 ? tailRegion.slice(0, boundaryIdx) : tailRegion).trimStart();

          // Hold back a short suffix so partial marker tags like "<<<FOO" aren't flashed as prose.
          const safeEnd = boundaryIdx >= 0 ? sceneSlice.length : Math.max(0, sceneSlice.length - 12);
          if (safeEnd > streamedSceneLen) {
            const deltaText = sceneSlice.slice(streamedSceneLen, safeEnd);
            streamedSceneLen = safeEnd;
            sseSend(res, "chunk", { text: deltaText });
          }
        }
      }

      if (!clientClosed) {
        const repaired = repairEnvelope(fullRaw, data.state);
        if (!fullRaw.trim()) {
          sseSend(res, "error", { error: "The archive returned an empty narration. Try again." });
        } else {
          sseSend(res, "done", { text: repaired });
        }
      }
    } catch (err) {
      console.error("[api/ai/play-turn-stream]", err instanceof Error ? err.message : err);
      if (!clientClosed) {
        sseSend(res, "error", { error: formatApiError(err) });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post("/api/ai/play-turn", async (req, res) => {
    if (!allowIp(req)) {
      res.status(429).json({ ok: false, error: "Too many requests. Please wait a minute and try again." });
      return;
    }

    let data: ValidatedTurn;
    try {
      data = validatePlayTurnInput(req.body) as ValidatedTurn;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid turn request.";
      res.status(400).json({ ok: false, error: message });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: "No GEMINI_API_KEY is configured in Settings > Secrets. You can also use Copy Prompt / Paste Reply for manual play.",
      });
      return;
    }

    const style = parseTurnStyle(req.body?.style);
    const { systemInstruction } = buildContextAndPrompt(data, style);
    const input = buildConversationInput(data);
    const structuredInstruction = `${systemInstruction}\n\nReturn a JSON object matching the required schema: "scene" (prose only), "footer" ({ time, day, floor, interrupt, prompt }), and "stateJson" (JSON string of changed STATE delta fields only).`;

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const interaction = await ai.interactions.create({
          model: AI_MODEL,
          system_instruction: structuredInstruction,
          input,
          generation_config: { thinking_level: "low" },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: STRUCTURED_RESPONSE_SCHEMA,
          },
          store: false,
        });

        const raw = interaction.output_text?.trim() ?? "";
        const parsed = tryRepairJson(raw);
        if (parsed && typeof parsed.scene === "string" && parsed.scene.trim()) {
          const defaults = parseClockDefaults(data.state);
          const f = (parsed.footer && typeof parsed.footer === "object"
            ? parsed.footer
            : {}) as Record<string, unknown>;
          const interrupt =
            f.interrupt === "important" || f.interrupt === "critical" || f.interrupt === "emergency"
              ? f.interrupt
              : "normal";
          const rawStateStr = typeof parsed.stateJson === "string" ? parsed.stateJson : "{}";
          const repairedStateObj = tryRepairJson(rawStateStr) ?? {};
          const envelope = [
            "<<<SCENE>>>",
            parsed.scene.trim(),
            "<<<FOOTER>>>",
            `Time: ${typeof f.time === "string" && f.time ? f.time : defaults.time}`,
            `Day: ${typeof f.day === "string" && f.day ? f.day : defaults.day}`,
            `Floor: ${typeof f.floor === "string" && f.floor ? f.floor : defaults.floor}`,
            `Interrupt: ${interrupt}`,
            `Prompt: ${typeof f.prompt === "string" && f.prompt ? f.prompt : "Open the Platform"}`,
            "<<<STATE>>>",
            JSON.stringify(repairedStateObj, null, 2),
            "<<<END>>>",
          ].join("\n");
          res.json({ ok: true, text: envelope });
          return;
        }

        if (raw) {
          res.json({ ok: true, text: repairEnvelope(raw, data.state) });
          return;
        }
        throw new Error("Empty model response");
      } catch (err) {
        lastError = err;
        if (attempt < 2 && isTransientError(err)) {
          await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
          continue;
        }
        break;
      }
    }

    console.error("[api/ai/play-turn]", lastError instanceof Error ? lastError.message : lastError);
    res.status(502).json({ ok: false, error: formatApiError(lastError) });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Egunsentia V4.5 Demo listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
