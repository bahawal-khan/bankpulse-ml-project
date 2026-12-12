import { afterEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
const mockFetch = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: status < 400, status, json: async () => body })));

afterEach(() => vi.unstubAllGlobals());

const customer = { age: 41, job: "management", marital: "married", education: "tertiary", default: "no", balance: 1500, housing: "no", loan: "no", contact: "cellular", day: 15, month: "may", campaign: 2, pdays: -1, previous: 0, poutcome: "unknown" };

describe("api client", () => {
  it("returns parsed JSON on success", async () => {
    mockFetch(200, { probability: 0.5 });
    const { predictOne } = await import("@/lib/api");
    expect((await predictOne(customer)).probability).toBe(0.5);
  });
  it("turns validation errors into one readable message", async () => {
    mockFetch(422, { detail: [{ field: "age", message: "Input should be >= 18" }] });
    const { predictOne } = await import("@/lib/api");
    await expect(predictOne(customer)).rejects.toThrow("age: Input should be >= 18");
  });
  it("shows a friendly message on 401 and 429", async () => {
    const { predictOne } = await import("@/lib/api");
    mockFetch(401, { detail: "x" });
    await expect(predictOne(customer)).rejects.toThrow(/sign in again/i);
    mockFetch(429, { detail: "x" });
    await expect(predictOne(customer)).rejects.toThrow(/too many requests/i);
  });
  it("explains network failures without leaking internals", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed ECONNREFUSED 10.0.0.1"); }));
    const { predictOne } = await import("@/lib/api");
    await expect(predictOne(customer)).rejects.toThrow(/Cannot reach the prediction server/);
    await expect(predictOne(customer)).rejects.not.toThrow(/10\.0\.0\.1/);
  });
  it("never sends credentials in the URL", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    vi.stubGlobal("fetch", f);
    const { predictOne } = await import("@/lib/api");
    await predictOne(customer);
    const url = String((f.mock.calls as unknown as unknown[][])[0][0]);
    expect(url).toBe("http://api.test/api/predict");
    expect(url).not.toMatch(/token|key|password/i);
  });
});

describe("chatbot client", () => {
  it("posts the question and only the last 3 earlier questions, without any auth header", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ status: "answered", answer: "hi", sources: [], confidence: 1, mode: "extractive", flags: [], latency_ms: 3 }) }));
    vi.stubGlobal("fetch", f);
    const { askChat } = await import("@/lib/api");
    const r = await askChat("what is shap", ["a", "b", "c", "d", "e"]);
    expect(r.answer).toBe("hi");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/api/chat");
    expect(JSON.parse(init.body as string)).toEqual({ message: "what is shap", history: ["c", "d", "e"] });
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
  it("shows a friendly message when the visitor is rate limited", async () => {
    mockFetch(429, { detail: "x" });
    const { askChat } = await import("@/lib/api");
    await expect(askChat("hello")).rejects.toThrow(/too many requests/i);
  });
});

describe("chatbot streaming client", () => {
  const enc = new TextEncoder();
  const frame = (ev: string, d: object) => `event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`;
  const streamOf = (parts: string[]) => new ReadableStream<Uint8Array>({ start(c) { parts.forEach((p) => c.enqueue(enc.encode(p))); c.close(); } });
  const body = frame("start", { status: "answered" }) + frame("token", { t: "You can upload " }) + frame("token", { t: "5,000 rows." })
    + frame("done", { status: "answered", reason: null, sources: [{ id: "s1", title: "CSV", section: 3 }], confidence: 0.9, mode: "extractive", flags: [], latency_ms: 4, chars: 26 });

  it("rebuilds the answer from tokens, even when a frame is split across network chunks", async () => {
    const cut = Math.floor(body.length / 2) + 3;
    const f = vi.fn(async () => ({ ok: true, status: 200, body: streamOf([body.slice(0, cut), body.slice(cut)]) }));
    vi.stubGlobal("fetch", f);
    const { streamChat } = await import("@/lib/api");
    const pieces: string[] = [];
    const r = await streamChat("how many rows", ["a", "b", "c", "d"], (t) => pieces.push(t));
    expect(pieces).toEqual(["You can upload ", "5,000 rows."]);
    expect(r.answer).toBe("You can upload 5,000 rows.");
    expect(r.sources[0].title).toBe("CSV");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/api/chat/stream");
    expect(JSON.parse(init.body as string).history).toEqual(["b", "c", "d"]);
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
  it("does not retry on a rate limit (429) and shows the friendly message", async () => {
    const f = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({ detail: "x" }) }));
    vi.stubGlobal("fetch", f);
    const { streamChat } = await import("@/lib/api");
    await expect(streamChat("hello", [], () => {})).rejects.toThrow(/too many requests/i);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("falls back to the normal request when streaming is not possible", async () => {
    const f = vi.fn(async (url: string) => {
      if (String(url).endsWith("/stream")) throw new TypeError("network");
      return { ok: true, status: 200, json: async () => ({ status: "answered", answer: "plain", sources: [], confidence: 1, mode: "extractive", flags: [], latency_ms: 1 }) };
    });
    vi.stubGlobal("fetch", f);
    const { streamChat } = await import("@/lib/api");
    const r = await streamChat("hello", [], () => {});
    expect(r.answer).toBe("plain");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("reports a cut-off stream instead of showing half an answer as complete", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, body: streamOf([frame("start", { status: "answered" }) + frame("token", { t: "Half an" })]) }));
    vi.stubGlobal("fetch", f);
    const { streamChat } = await import("@/lib/api");
    await expect(streamChat("hello", [], () => {})).rejects.toThrow(/cut off/i);
  });
  it("stops quietly when the caller cancels", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => { const e = new Error("aborted"); e.name = "AbortError"; if (init.signal?.aborted) throw e; throw e; });
    vi.stubGlobal("fetch", f);
    const { streamChat } = await import("@/lib/api");
    const ac = new AbortController(); ac.abort();
    await expect(streamChat("hello", [], () => {}, ac.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
