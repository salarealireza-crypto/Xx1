export async function grokStatus(): Promise<{ linked: boolean; model?: string }> {
  try {
    const res = await fetch("/api/ai/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) return { linked: false };
    const data = (await res.json()) as { linked?: boolean; model?: string };
    return { linked: Boolean(data.linked), model: data.model };
  } catch {
    return { linked: false };
  }
}
