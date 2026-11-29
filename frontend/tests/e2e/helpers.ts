import type { BrowserContext, Page } from "@playwright/test";

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const JWT = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", role: "authenticated", exp: 4102444800 })}.sig`;
export const USER = { id: "11111111-1111-1111-1111-111111111111", aud: "authenticated", role: "authenticated", email: "tester@example.com", user_metadata: { full_name: "Test User" }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
export const SESSION = { access_token: JWT, refresh_token: "r", expires_in: 3600, expires_at: 4102444800, token_type: "bearer", user: USER };
export const STORAGE_KEY = "sb-testproj-auth-token";

export const GOOD = { age: 41, job: "management", marital: "married", education: "tertiary", default: "no", balance: 1500, housing: "no", loan: "no", contact: "cellular", day: 15, month: "may", campaign: 2, pdays: -1, previous: 0, poutcome: "unknown" };
export const HEADER = "age,job,marital,education,default,balance,housing,loan,contact,day,month,campaign,pdays,previous,poutcome";
export const ROW = "41,management,married,tertiary,no,1500,no,no,cellular,15,may,2,-1,0,unknown";

export interface Seen { method: string; url: string; auth?: string; body?: string }

/** Pretends to be Supabase. Records every request so tests can check what was sent. */
export async function mockSupabase(ctx: BrowserContext, opts: { signedIn?: boolean; empty?: boolean } = {}) {
  const seen: Seen[] = [];
  const { signedIn = true, empty = false } = opts;
  if (signedIn) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify(SESSION)] as const);
  await ctx.route("**/testproj.supabase.co/**", async (route) => {
    const req = route.request(); const u = req.url(); const m = req.method();
    seen.push({ method: m, url: u, auth: req.headers()["authorization"], body: req.postData() ?? undefined });
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const js = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (u.includes("/auth/v1/user")) return js(USER);
    if (u.includes("/auth/v1/otp") || u.includes("/auth/v1/resend")) return js({});
    if (u.includes("/auth/v1/signup")) return js({ ...USER, identities: [{}] });
    if (u.includes("/auth/v1/verify")) return js(SESSION);
    if (u.includes("/auth/v1/token")) return js(SESSION);
    if (u.includes("dashboard_summary")) return js(empty ? {} : { total_predictions: 1250, total_batches: 4, predicted_subscribe: 310, avg_probability: 0.2412, tier_high: 280, tier_medium: 410, tier_low: 560 });
    if (u.includes("daily_predictions")) return js(empty ? [] : Array.from({ length: 12 }, (_, i) => ({ day: `2026-11-${String(i + 10).padStart(2, "0")}`, predictions: 40 + i * 9, predicted_subscribe: 10 + i * 2 })));
    if (u.includes("segment_breakdown")) return js(empty ? [] : [0, 1, 2, 3].map((i) => ({ segment_id: i, customers: 100 + i * 70, predicted_subscribe: 10 * i, avg_probability: 0.05 + i * 0.07 })));
    if (u.includes("/rest/v1/prediction_batches") && m === "POST") return js({ id: "b1" }, 201);
    if (u.includes("/rest/v1/prediction_batches")) return js(empty ? [] : [{ id: "b1", title: "sample_customers", source: "csv", file_name: "sample_customers.csv", total_rows: 25, valid_rows: 25, invalid_rows: 0, predicted_subscribe: 6, avg_probability: 0.21, tier_high: 6, tier_medium: 9, tier_low: 10, created_at: "2026-11-29T10:00:00Z" }]);
    if (u.includes("/rest/v1/predictions") && m === "POST") return js([], 201);
    if (u.includes("/rest/v1/predictions")) return js([{ id: "p1", batch_id: "b1", row_number: 1, customer_ref: "C1", input: GOOD, probability: 0.62, prediction: "subscribe", tier: "High", segment_id: 2, reasons: ["Contact channel = cellular (+)"], created_at: "2026-11-29T10:00:00Z" }]);
    if (u.includes("/rest/v1/reports")) return js([], 201);
    return js([]);
  });
  return seen;
}

export const sampleCsv = (extraCol = "", extraVal = "") => `${HEADER}${extraCol ? "," + extraCol : ""}\n${ROW}${extraVal ? "," + extraVal : ""}\n`;

export async function noHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
