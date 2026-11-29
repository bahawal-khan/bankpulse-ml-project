import clsx, { type ClassValue } from "clsx";

export const cn = (...v: ClassValue[]) => clsx(v);
export const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
export const num = (v: number) => new Intl.NumberFormat("en-US").format(v);
export const eur = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);
export const dateTime = (s: string) =>
  new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const TIER_COLOR: Record<string, string> = { High: "#10b981", Medium: "#f59e0b", Low: "#94a3b8" };
export const SEGMENT_COLOR = ["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];

export const TIER_TEXT: Record<string, string> = {
  High: "Call first. This customer is likely to say yes.",
  Medium: "Worth a call if capacity allows.",
  Low: "Unlikely to subscribe. Call last or use a cheaper channel.",
};

export const FEATURE_LABEL: Record<string, string> = {
  age: "Age", job: "Job", marital: "Marital status", education: "Education", default: "Credit in default",
  balance: "Account balance", housing: "Housing loan", loan: "Personal loan", contact: "Contact channel",
  day: "Day of month", month: "Month", campaign: "Contacts this campaign", pdays: "Days since last campaign",
  previous: "Earlier contacts", poutcome: "Previous outcome",
};

export const SAMPLE_CUSTOMER = {
  age: 41, job: "management", marital: "married", education: "tertiary", default: "no", balance: 1500,
  housing: "no", loan: "no", contact: "cellular", day: 15, month: "may", campaign: 2, pdays: -1, previous: 0, poutcome: "unknown",
};

/** Minimal CSV parser (handles quotes, "," or ";" separator). Returns lower-cased header keys. */
export function parseCsv(text: string): Record<string, string>[] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let cur: string[] = [], cell = "", q = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) {
      if (c === '"') { if (clean[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { cur.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      cur.push(cell); cell = "";
      if (cur.some((x) => x.trim() !== "")) rows.push(cur);
      cur = [];
    } else cell += c;
  }
  if (cell !== "" || cur.length) { cur.push(cell); if (cur.some((x) => x.trim() !== "")) rows.push(cur); }
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    let s = v == null ? "" : String(v);
    // CSV / formula injection: Excel and Sheets run cells that start with = + - @ (or tab / CR). Neutralise text cells.
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

export function downloadBlob(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
