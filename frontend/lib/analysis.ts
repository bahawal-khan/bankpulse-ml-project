import type { BatchRow, Prediction } from "./types";
import { pct } from "./utils";

export function summarize(rows: BatchRow[]) {
  const n = rows.length;
  const tiers: Record<string, number> = { High: 0, Medium: 0, Low: 0 };
  const segs: Record<string, number> = {};
  let sub = 0, sum = 0;
  for (const r of rows) {
    tiers[r.tier] = (tiers[r.tier] ?? 0) + 1;
    if (r.segment != null) segs[String(r.segment)] = (segs[String(r.segment)] ?? 0) + 1;
    if (r.prediction === "subscribe") sub++;
    sum += r.probability;
  }
  return { n, tiers, segs, subscribe: sub, avg: n ? sum / n : 0, subscribeRate: n ? sub / n : 0 };
}

/** Share of expected subscribers captured by calling the top `frac` of customers in ranked order. */
export function capturedShare(probs: number[], frac: number) {
  const s = [...probs].sort((a, b) => b - a);
  const total = s.reduce((a, b) => a + b, 0) || 1;
  const k = Math.max(1, Math.round(s.length * frac));
  return s.slice(0, k).reduce((a, b) => a + b, 0) / total;
}

export function parseReason(t: string) {
  // "Contact channel = cellular (+)"
  const m = t.match(/^(.*?) = (.*) \(([+-])\)$/);
  return m ? { label: m[1], value: m[2], up: m[3] === "+" } : { label: t, value: "", up: true };
}

export function batchInsight(rows: BatchRow[]): string {
  if (!rows.length) return "";
  const probs = rows.map((r) => r.probability);
  const s = summarize(rows);
  const share = capturedShare(probs, 0.2);
  const parts = [
    `Out of ${s.n.toLocaleString()} customers, ${s.tiers.High.toLocaleString()} are High priority and ${s.subscribe.toLocaleString()} are predicted to subscribe.`,
    `If you call the top 20% of your ranked list first, you reach about ${Math.round(share * 100)}% of the subscribers the model expects in this file, against 20% with random calling.`,
  ];
  return parts.join(" ");
}

export function singleNarrative(p: Prediction): string {
  const ratio = p.base_rate ? p.probability / p.base_rate : 1;
  const ups = p.reasons.filter((r) => r.direction === "increases").slice(0, 3);
  const downs = p.reasons.filter((r) => r.direction === "decreases").slice(0, 3);
  let t = `This customer has a ${pct(p.probability)} chance of subscribing, `;
  t += ratio >= 1.1 ? `about ${ratio.toFixed(1)} times the average customer (${pct(p.base_rate)}). ` : ratio <= 0.9 ? `below the average customer (${pct(p.base_rate)}). ` : `close to the average customer (${pct(p.base_rate)}). `;
  t += p.tier === "High" ? "That puts them in the High priority tier: call early. " : p.tier === "Medium" ? "That is Medium priority: worth a call when capacity allows. " : "That is Low priority: call last or use a cheaper channel. ";
  if (ups.length) t += `Pushing the score up: ${ups.map((r) => `${r.label.toLowerCase()} (${r.value})`).join(", ")}. `;
  if (downs.length) t += `Holding it back: ${downs.map((r) => `${r.label.toLowerCase()} (${r.value})`).join(", ")}.`;
  return t.trim();
}
