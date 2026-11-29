import { describe, expect, it } from "vitest";
import { batchInsight, capturedShare, parseReason, singleNarrative, summarize } from "@/lib/analysis";
import type { BatchRow, Prediction } from "@/lib/types";

const row = (n: number, p: number, tier: BatchRow["tier"], seg: number | null = 1, pred: BatchRow["prediction"] = p >= 0.4 ? "subscribe" : "not_subscribe"): BatchRow =>
  ({ row: n, ref: null, probability: p, prediction: pred, tier, segment: seg, top_reasons: [] });

describe("summarize", () => {
  it("counts tiers, segments, subscribers and averages", () => {
    const s = summarize([row(1, 0.9, "High", 2), row(2, 0.3, "Medium", 1), row(3, 0.1, "Low", null)]);
    expect(s.n).toBe(3);
    expect(s.tiers).toEqual({ High: 1, Medium: 1, Low: 1 });
    expect(s.segs).toEqual({ "2": 1, "1": 1 });
    expect(s.subscribe).toBe(1);
    expect(s.avg).toBeCloseTo((0.9 + 0.3 + 0.1) / 3);
    expect(s.subscribeRate).toBeCloseTo(1 / 3);
  });
  it("handles an empty list", () => { expect(summarize([]).avg).toBe(0); expect(summarize([]).n).toBe(0); });
});

describe("capturedShare (gains)", () => {
  it("ranked calling beats random calling", () => {
    const probs = [0.9, 0.8, 0.1, 0.05, 0.05, 0.02, 0.02, 0.01, 0.01, 0.01];
    expect(capturedShare(probs, 0.2)).toBeGreaterThan(0.6);
    expect(capturedShare(probs, 1)).toBeCloseTo(1);
  });
  it("is order independent and never exceeds 1", () => {
    const a = [0.1, 0.9, 0.5], b = [0.9, 0.5, 0.1];
    expect(capturedShare(a, 0.34)).toBeCloseTo(capturedShare(b, 0.34));
    expect(capturedShare(a, 5)).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe("parseReason", () => {
  it("parses '<label> = <value> (+/-)'", () => {
    expect(parseReason("Contact channel = cellular (+)")).toEqual({ label: "Contact channel", value: "cellular", up: true });
    expect(parseReason("Month of contact = may (-)")).toEqual({ label: "Month of contact", value: "may", up: false });
  });
  it("falls back to the raw text for unknown formats", () => { expect(parseReason("weird text").label).toBe("weird text"); });
  it("keeps html as inert text (React escapes it on render)", () => {
    expect(parseReason("<img src=x onerror=alert(1)> = a (+)").label).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("narratives", () => {
  const p: Prediction = { probability: 0.62, prediction: "subscribe", tier: "High", threshold: 0.39, base_rate: 0.117, segment: null,
    reasons: [{ feature: "contact", label: "Contact channel", value: "cellular", contribution: 0.3, direction: "increases" },
              { feature: "month", label: "Month of contact", value: "may", contribution: -0.2, direction: "decreases" }] };
  it("explains a high score with up and down factors", () => {
    const t = singleNarrative(p);
    expect(t).toContain("62.0%");
    expect(t).toContain("High priority");
    expect(t).toContain("contact channel (cellular)");
    expect(t).toContain("Holding it back");
  });
  it("says 'below average' for a low score", () => {
    expect(singleNarrative({ ...p, probability: 0.05, tier: "Low" })).toContain("below the average");
  });
  it("batch insight mentions counts and the top-20% claim", () => {
    const rows = Array.from({ length: 10 }, (_, i) => row(i + 1, 0.9 - i * 0.08, i < 3 ? "High" : "Low"));
    const t = batchInsight(rows);
    expect(t).toContain("10 customers");
    expect(t).toContain("top 20%");
    expect(batchInsight([])).toBe("");
  });
});
