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
