import { supabase, supabaseConfigured } from "./supabase";
import type { BatchResult, ChatReply, Customer, ModelInfo, Prediction, SchemaInfo } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

/** Signed-in users send their Supabase access token so the API can tell who is calling. */
async function authHeader(): Promise<Record<string, string>> {
  if (!supabaseConfigured) return {};
  try {
    const { data } = await supabase().auth.getSession();
    return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
  } catch { return {}; }
}

/** Turns a failed HTTP response into a short, user-safe error. */
async function errorFromResponse(res: Response): Promise<ApiError> {
  let detail = `Server returned ${res.status}`;
  try {
    const body = await res.json();
    const d = body?.detail ?? body?.error ?? body;
    if (typeof d === "string") detail = d;
    else if (Array.isArray(d)) detail = d.map((x: { field?: string; message?: string }) => `${x.field ?? ""}: ${x.message ?? ""}`).join("; ");
    else if (d?.message) detail = d.message;
  } catch { /* not json */ }
  if (res.status === 401) detail = "Your session expired. Please sign in again.";
  if (res.status === 429) detail = "Too many requests. Please wait a minute and try again.";
  return new ApiError(detail, res.status);
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 60000, auth = true): Promise<T> {
  if (auth) init = { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...(await authHeader()) } };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, { ...init, signal: ctrl.signal });
    if (!res.ok) throw await errorFromResponse(res);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if ((e as Error).name === "AbortError") throw new ApiError("The prediction server took too long (it may be waking up). Please try again in a few seconds.");
    throw new ApiError("Cannot reach the prediction server. Check your internet and NEXT_PUBLIC_API_URL.");
  } finally { clearTimeout(t); }
}

export const getHealth = () => request<{ status: string; model_loaded: boolean; auth_required?: boolean }>("/api/health", undefined, 20000, false);
export const getSchema = () => request<SchemaInfo>("/api/schema", undefined, 60000, false);
export const getModel = () => request<ModelInfo>("/api/model", undefined, 60000, false);
export const predictOne = (c: Customer) =>
  request<Prediction>("/api/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
export const predictBatch = (file: File) => {
  const fd = new FormData(); fd.append("file", file);
  return request<BatchResult>("/api/predict/batch", { method: "POST", body: fd }, 120000);
};
export const sampleCsvUrl = `${API_URL}/api/sample-csv`;

/** Public help chatbot: no sign-in, no token is sent. `history` = the visitor's previous questions (for short follow-ups). */
export const askChat = (message: string, history: string[] = []) =>
  request<ChatReply>("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, history: history.slice(-3) }) }, 25000, false);

/** Parses a server-sent-events body into [event, data] pairs as the bytes arrive. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<[string, Record<string, unknown>]> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        let ev = "message", data = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event: ")) ev = line.slice(7);
          else if (line.startsWith("data: ")) data += line.slice(6);
        }
        if (!data) continue;
        try { yield [ev, JSON.parse(data)]; } catch { /* skip a broken frame */ }
      }
    }
  } finally { reader.releaseLock(); }
}

/**
 * Streaming version of askChat. `onToken` receives the answer piece by piece (already checked by the server's guardrails);
 * the promise resolves with the complete reply. `signal` lets the caller cancel (reset / close / unmount).
 * Falls back to the normal one-shot request if the browser or network cannot stream.
 */
export async function streamChat(message: string, history: string[], onToken: (piece: string, status: ChatReply["status"]) => void, signal?: AbortSignal): Promise<ChatReply> {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  const timer = setTimeout(() => ctrl.abort(), 30000);
  let got = false;
  try {
    const res = await fetch(`${API_URL}/api/chat/stream`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
      body: JSON.stringify({ message, history: history.slice(-3) }),
    });
    if (!res.ok) throw await errorFromResponse(res);
    if (!res.body) throw new ApiError("Streaming is not supported here.");
    let text = "", meta: Record<string, unknown> | null = null, status: ChatReply["status"] = "answered";
    for await (const [ev, data] of readEvents(res.body)) {
      if (ev === "start" && typeof data.status === "string") status = data.status as ChatReply["status"];
      else if (ev === "token" && typeof data.t === "string") { got = true; text += data.t; onToken(data.t, status); }
      else if (ev === "done") meta = data;
    }
    if (!meta) throw new ApiError("The answer was cut off. Please try again.");
    return { ...(meta as unknown as Omit<ChatReply, "answer">), answer: text };
  } catch (e) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    if (e instanceof ApiError && e.status > 0) throw e;
    if (!got) return askChat(message, history);                     // could not stream at all: use the normal request
    if ((e as Error).name === "AbortError") throw new ApiError("The answer took too long. Please try again.");
    throw e instanceof ApiError ? e : new ApiError("The connection dropped while answering. Please try again.");
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); }
}
