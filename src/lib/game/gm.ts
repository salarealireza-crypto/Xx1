import type { MemoryPack } from "./types";

export type ChatBeat = { role: "player" | "scene"; text: string };

export type TurnStyle = {
  tone?: "concise" | "rich" | "tactical";
  focus?: "auto" | "dialogue" | "politics" | "field" | "crisis";
};

export type TurnRequestData = {
  action: string;
  history: ChatBeat[];
  state: string;
  memory: MemoryPack;
  style?: TurnStyle;
};

export type PlayTurnResult =
  | { ok: true; text: string }
  | { ok: false; error: string };

export type BuildPromptResult =
  | { ok: true; prompt: string; turnCount: number; summaryReminder?: boolean }
  | { ok: false; error: string };

export async function buildManualPrompt(data: TurnRequestData): Promise<BuildPromptResult> {
  const res = await fetch("/api/ai/build-prompt", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = (await res.json().catch(() => null)) as BuildPromptResult | null;
  if (!body || typeof body !== "object" || typeof body.ok !== "boolean") {
    return { ok: false, error: "Could not build the prompt right now." };
  }
  return body;
}

export async function playTurn(input: { data: TurnRequestData }): Promise<PlayTurnResult> {
  const res = await fetch("/api/ai/play-turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input.data),
  });

  const data = (await res.json().catch(() => null)) as PlayTurnResult | null;
  if (!data || typeof data !== "object" || typeof data.ok !== "boolean") {
    return {
      ok: false,
      error: "The line to the Hall returned an unreadable response. Try again.",
    };
  }
  return data;
}

export async function playTurnStream(
  data: TurnRequestData,
  onChunk: (chunk: string) => void,
): Promise<PlayTurnResult> {
  const res = await fetch("/api/ai/play-turn-stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    // Non-SSE fallback (e.g., 400/429/503 JSON error or fallback payload).
    const body = (await res.json().catch(() => null)) as PlayTurnResult | null;
    if (body && typeof body === "object" && typeof body.ok === "boolean") {
      return body;
    }
    return {
      ok: false,
      error: "The line to the Hall returned an unexpected response.",
    };
  }

  if (!res.body) {
    return playTurn({ data });
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalText = "";
  let streamError: string | null = null;

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (!dataLines.length) return;
    const rawJson = dataLines.join("\n");
    try {
      const parsed = JSON.parse(rawJson) as { text?: string; error?: string };
      if (eventName === "chunk" && typeof parsed.text === "string" && parsed.text) {
        onChunk(parsed.text);
      } else if (eventName === "done" && typeof parsed.text === "string") {
        finalText = parsed.text;
      } else if (eventName === "error" && typeof parsed.error === "string") {
        streamError = parsed.error;
      }
    } catch {
      /* ignore malformed keepalive frame */
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep = buffer.indexOf("\n\n");
    while (sep >= 0) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      if (block.trim()) processBlock(block);
      sep = buffer.indexOf("\n\n");
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) processBlock(buffer);

  if (streamError) {
    return { ok: false, error: streamError };
  }
  if (!finalText) {
    return { ok: false, error: "The stream closed before the scene finished." };
  }
  return { ok: true, text: finalText };
}
