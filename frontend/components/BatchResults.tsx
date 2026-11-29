"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, FileText, FileType2, Loader2, Percent, Search, Sparkles, Target, Users, X, Zap } from "lucide-react";
import { GainsChart, HBars, ProbabilityHistogram, SegmentBars, TierDonut, TierLegend } from "./charts";
import ExplainPanel from "./ExplainPanel";
import Typewriter from "./Typewriter";
import { Card, Notice, Stat, TierBadge } from "./ui";
import { batchInsight, parseReason, summarize } from "@/lib/analysis";
import { predictOne } from "@/lib/api";
import { makeDocx, makePdf } from "@/lib/report";
import { logReport } from "@/lib/store";
import { cn, downloadBlob, pct, toCsv } from "@/lib/utils";
import type { BatchRow, Customer, Prediction } from "@/lib/types";

const INT = ["age", "balance", "day", "campaign", "pdays", "previous"];
function toCustomer(x: Record<string, unknown>): Customer {
  const o: Record<string, unknown> = { ...x };
  for (const k of INT) o[k] = Number(o[k]);
  return o as unknown as Customer;
}

interface Props {
  title: string; rows: BatchRow[]; errors?: { row: number; error: string }[]; threshold?: number;
  inputs?: (Record<string, unknown> | undefined)[]; batchId?: string | null; saved?: boolean;
}

export default function BatchResults({ title, rows, errors = [], threshold = 0.39, inputs = [], batchId, saved }: Props) {
  const s = useMemo(() => summarize(rows), [rows]);
  const probs = useMemo(() => rows.map((r) => r.probability), [rows]);
  const insight = useMemo(() => batchInsight(rows), [rows]);

  // filter / sort / paging
  const [tier, setTier] = useState<string>("All");
  const [q, setQ] = useState("");
  const [asc, setAsc] = useState(false);
  const [page, setPage] = useState(0);
  const PER = 10;
  const view = useMemo(() => {
    let r = rows;
    if (tier !== "All") r = r.filter((x) => x.tier === tier);
    if (q.trim()) r = r.filter((x) => (x.ref ?? `row ${x.row}`).toLowerCase().includes(q.trim().toLowerCase()));
    return [...r].sort((a, b) => (asc ? a.probability - b.probability : b.probability - a.probability));
  }, [rows, tier, q, asc]);
  useEffect(() => setPage(0), [tier, q, asc, rows]);
  const pages = Math.max(1, Math.ceil(view.length / PER));

  // charts data
  const segData = Object.entries(s.segs).map(([k, v]) => ({ segment: Number(k), customers: v, avg: avgBySeg(rows, Number(k)) })).sort((a, b) => a.segment - b.segment);
  const drivers = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => r.top_reasons.forEach((t) => { const p = parseReason(t); m.set(p.label, (m.get(p.label) ?? 0) + 1); }));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value }));
  }, [rows]);

  // explain modal
  const [open, setOpen] = useState<BatchRow | null>(null);
  const [exp, setExp] = useState<Prediction | null>(null);
  const [expErr, setExpErr] = useState("");
  const [expBusy, setExpBusy] = useState(false);
  async function explain(r: BatchRow) {
    setOpen(r); setExp(null); setExpErr("");
    const inp = inputs[r.row - 1];
    if (!inp || Object.keys(inp).length < 15) { setExpErr("The original input for this row is not available, so a full explanation cannot be recomputed."); return; }
    setExpBusy(true);
    try { setExp(await predictOne(toCustomer(inp))); } catch (e) { setExpErr((e as Error).message); } finally { setExpBusy(false); }
  }

  const [busy, setBusy] = useState("");
  async function report(kind: "pdf" | "docx") {
    setBusy(kind);
    try { await (kind === "pdf" ? makePdf : makeDocx)(title, rows, threshold); logReport(title, kind, batchId).catch(() => {}); } finally { setBusy(""); }
  }
  function csv() {
    const data = [...rows].sort((a, b) => b.probability - a.probability).map((r, i) => ({
      rank: i + 1, row: r.row, customer: r.ref ?? "", probability: r.probability, tier: r.tier, prediction: r.prediction, segment: r.segment ?? "",
      reasons: r.top_reasons.join(" | "), ...(inputs[r.row - 1] ?? {}),
    }));
    downloadBlob(`bankpulse-${title.replace(/[^\w-]+/g, "_")}.csv`, toCsv(data), "text/csv");
  }

  return (
    <div className="space-y-5">
      {/* insight banner */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-600 p-5 text-white shadow-glow sm:p-6">
        <div className="bg-grid absolute inset-0 opacity-20" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/80"><Sparkles size={14} />What this means for you</div>
            <p className="mt-2 min-h-[4.5rem] max-w-3xl text-[15px] leading-relaxed sm:min-h-[3rem]"><Typewriter phrases={[insight]} loop={false} speed={12} /></p>
          </div>
          <div className="no-print flex shrink-0 flex-wrap gap-2">
            <button onClick={csv} className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-semibold backdrop-blur transition hover:bg-white/25"><Download size={15} />CSV</button>
            <button onClick={() => report("pdf")} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-semibold backdrop-blur transition hover:bg-white/25">{busy === "pdf" ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}PDF</button>
            <button onClick={() => report("docx")} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-semibold backdrop-blur transition hover:bg-white/25">{busy === "docx" ? <Loader2 size={15} className="animate-spin" /> : <FileType2 size={15} />}Word</button>
          </div>
        </div>
        {saved && <div className="relative mt-3 text-xs text-white/80">Saved to your history.</div>}
      </motion.div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat icon={Users} label="Customers scored" value={s.n} delay={0} />
        <Stat icon={Target} label="Predicted to subscribe" value={s.subscribe} hint={`${pct(s.subscribeRate)} of the file`} tone="good" delay={0.05} />
        <Stat icon={Percent} label="Average probability" value={s.avg * 100} decimals={1} suffix="%" tone="brand2" delay={0.1} />
        <Stat icon={Zap} label="High priority" value={s.tiers.High} hint="call these first" tone="warn" delay={0.15} />
      </div>
      {errors.length > 0 && (
        <Notice tone="warn"><div className="flex items-start gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0" /><div><b>{errors.length} row(s) could not be scored</b> and were skipped:
          <ul className="mt-1 list-disc pl-5 text-xs">{errors.slice(0, 5).map((e) => <li key={e.row}>Row {e.row}: {e.error}</li>)}{errors.length > 5 && <li>…and {errors.length - 5} more</li>}</ul></div></div></Notice>
      )}

      {/* charts */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Priority tiers" subtitle="How your customers split"><TierDonut counts={s.tiers} /><TierLegend counts={s.tiers} /></Card>
        <Card title="Probability spread" subtitle="Green bars are above the decision line" className="lg:col-span-2"><ProbabilityHistogram probs={probs} threshold={threshold} /></Card>
        <Card title="Gains: ranked vs random calling" subtitle="Share of expected subscribers reached as you work down the list" className="lg:col-span-2"><GainsChart probs={probs} /></Card>
        <Card title="Customer segments" subtitle="Bars: customers · line: average probability">{segData.length ? <SegmentBars data={segData} /> : <p className="py-10 text-center text-sm text-mute">No segment data.</p>}</Card>
        <Card title="Most influential factors" subtitle="How often each factor is among a customer's top 3 reasons" className="lg:col-span-3">
          <HBars data={drivers} decimals={0} color="#6366f1" />
        </Card>
      </div>

      {/* table */}
      <Card title="Ranked customers" subtitle="Click “Explain” to see the full reasoning for any customer"
        action={<div className="no-print flex flex-wrap gap-2">
          <div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input !w-40 !py-1.5 pl-8 text-xs" placeholder="Search customer" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {["All", "High", "Medium", "Low"].map((t) => <button key={t} onClick={() => setTier(t)} className={cn("rounded-lg border px-2.5 py-1 text-xs font-semibold transition", tier === t ? "border-brand bg-brand/10 text-brand" : "border-line text-mute hover:text-ink")}>{t}</button>)}
        </div>}>
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-mute"><tr className="border-b border-line">
              <th className="px-5 py-2.5">Customer</th>
              <th className="px-3 py-2.5"><button onClick={() => setAsc(!asc)} className="font-semibold uppercase hover:text-ink">Probability {asc ? "↑" : "↓"}</button></th>
              <th className="px-3 py-2.5">Tier</th><th className="px-3 py-2.5">Seg.</th><th className="px-3 py-2.5">Main reasons</th><th className="px-5 py-2.5" /></tr></thead>
            <tbody>
              {view.slice(page * PER, page * PER + PER).map((r) => (
                <tr key={r.row} className="border-b border-line/60 transition hover:bg-surface2/60">
                  <td className="px-5 py-3 font-medium">{r.ref ?? `Row ${r.row}`}</td>
                  <td className="px-3 py-3"><div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded-full bg-surface2"><div className="h-full rounded-full bg-gradient-to-r from-brand to-brand2" style={{ width: `${r.probability * 100}%` }} /></div><span className="w-12 text-xs font-semibold tabular-nums">{pct(r.probability)}</span></div></td>
                  <td className="px-3 py-3"><TierBadge tier={r.tier} /></td>
                  <td className="px-3 py-3 text-mute">{r.segment ?? "-"}</td>
                  <td className="px-3 py-3"><div className="flex flex-wrap gap-1">{r.top_reasons.slice(0, 3).map((t, i) => { const p = parseReason(t); return <span key={i} className={cn("rounded-md px-1.5 py-0.5 text-[11px]", p.up ? "bg-good/10 text-good" : "bg-bad/10 text-bad")}>{p.up ? "▲" : "▼"} {p.label}{p.value && `: ${p.value}`}</span>; })}</div></td>
                  <td className="px-5 py-3 text-right"><button onClick={() => explain(r)} className="rounded-lg border border-line px-2.5 py-1 text-xs font-semibold transition hover:border-brand hover:text-brand">Explain</button></td>
                </tr>
              ))}
              {!view.length && <tr><td colSpan={6} className="py-10 text-center text-mute">No customers match this filter.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-mute">
          <span>{view.length.toLocaleString()} customers · page {page + 1} of {pages}</span>
          <div className="flex gap-1"><button className="btn-ghost !px-2 !py-1.5" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
            <button className="btn-ghost !px-2 !py-1.5" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight size={16} /></button></div>
        </div>
      </Card>

      {/* explain modal */}
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setOpen(null)}>
            <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-t-3xl border border-line bg-bg p-4 shadow-2xl sm:rounded-3xl sm:p-6">
              <div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-semibold">Explanation: {open.ref ?? `Row ${open.row}`}</h3><button aria-label="Close" onClick={() => setOpen(null)} className="grid h-9 w-9 place-items-center rounded-xl border border-line hover:bg-surface2"><X size={16} /></button></div>
              {expBusy && <div className="grid place-items-center py-16"><Loader2 className="animate-spin text-brand" size={28} /></div>}
              {expErr && <Notice tone="warn">{expErr}</Notice>}
              {exp && <ExplainPanel p={exp} />}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function avgBySeg(rows: BatchRow[], seg: number) {
  const r = rows.filter((x) => x.segment === seg);
  return r.length ? r.reduce((a, b) => a + b.probability, 0) / r.length : 0;
}
