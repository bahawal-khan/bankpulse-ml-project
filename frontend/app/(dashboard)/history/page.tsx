"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, FileSpreadsheet, History as HistoryIcon, Loader2, Trash2, User } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/AppShell";
import BatchResults from "@/components/BatchResults";
import { EmptyState, Notice, Skeleton } from "@/components/ui";
import { deleteBatch, getBatchPredictions, listBatches } from "@/lib/store";
import { dateTime, pct } from "@/lib/utils";
import type { BatchRecord, BatchRow } from "@/lib/types";

function toRows(preds: Awaited<ReturnType<typeof getBatchPredictions>>): BatchRow[] {
  return preds.map((p, i) => ({
    row: p.row_number ?? i + 1, ref: p.customer_ref, probability: Number(p.probability), prediction: p.prediction as BatchRow["prediction"], tier: p.tier, segment: p.segment_id,
    top_reasons: Array.isArray(p.reasons) ? p.reasons.map((r: unknown) => typeof r === "string" ? r : `${(r as { label: string }).label} = ${(r as { value: string }).value} (${(r as { direction: string }).direction === "increases" ? "+" : "-"})`).slice(0, 6) : [],
  }));
}

export default function HistoryPage() {
  const [list, setList] = useState<BatchRecord[] | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<BatchRecord | null>(null);
  const [data, setData] = useState<{ rows: BatchRow[]; inputs: (Record<string, unknown> | undefined)[] } | null>(null);
  const [loading, setLoading] = useState(false);

  const load = () => listBatches().then(setList).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function open(b: BatchRecord) {
    setSel(b); setData(null); setLoading(true);
    try {
      const preds = await getBatchPredictions(b.id);
      const inputs: (Record<string, unknown> | undefined)[] = [];
      preds.forEach((p, i) => { inputs[(p.row_number ?? i + 1) - 1] = p.input; });
      setData({ rows: toRows(preds), inputs });
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }
  async function remove(b: BatchRecord) {
    if (!confirm(`Delete "${b.title}" and its ${b.valid_rows} predictions? This cannot be undone.`)) return;
    await deleteBatch(b.id); setList((l) => l?.filter((x) => x.id !== b.id) ?? null); if (sel?.id === b.id) { setSel(null); setData(null); }
  }

  if (sel) {
    return (
      <>
        <button onClick={() => { setSel(null); setData(null); }} className="mb-4 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={15} />All runs</button>
        <PageHeader title={sel.title} subtitle={`${dateTime(sel.created_at)} · ${sel.source === "csv" ? "CSV upload" : "Single customer"}`} />
        {loading && <div className="grid place-items-center py-20"><Loader2 className="animate-spin text-brand" size={30} /></div>}
        {err && <Notice tone="bad">{err}</Notice>}
        {data && <BatchResults title={sel.title} rows={data.rows} inputs={data.inputs} batchId={sel.id} />}
      </>
    );
  }

  return (
    <>
      <PageHeader title="History" subtitle="Every prediction run you have saved. Only you can see these." />
      {err && <Notice tone="bad">{err}</Notice>}
      {!list && !err && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      {list && !list.length && <EmptyState icon={HistoryIcon} title="No runs yet" text="Your single predictions and CSV uploads will appear here automatically." action={<Link href="/predict" className="btn-primary">Make a prediction</Link>} />}
      <div className="space-y-3">
        {list?.map((b, i) => {
          const tot = b.tier_high + b.tier_medium + b.tier_low || 1;
          return (
            <motion.div key={b.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card card-hover flex flex-wrap items-center gap-4 p-4">
              <button onClick={() => open(b)} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">{b.source === "csv" ? <FileSpreadsheet size={22} /> : <User size={22} />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{b.title}</span>
                  <span className="block text-xs text-mute">{dateTime(b.created_at)} · {b.valid_rows.toLocaleString()} customers · {b.predicted_subscribe} predicted yes{b.avg_probability != null && ` · avg ${pct(Number(b.avg_probability))}`}</span>
                  <span className="mt-2 flex h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-surface2">
                    <span style={{ width: `${(b.tier_high / tot) * 100}%`, background: "#10b981" }} /><span style={{ width: `${(b.tier_medium / tot) * 100}%`, background: "#f59e0b" }} /><span style={{ width: `${(b.tier_low / tot) * 100}%`, background: "#94a3b8" }} />
                  </span>
                </span>
              </button>
              <button aria-label="Delete run" onClick={() => remove(b)} className="grid h-9 w-9 place-items-center rounded-xl border border-line text-mute transition hover:border-bad hover:text-bad"><Trash2 size={16} /></button>
            </motion.div>
          );
        })}
      </div>
    </>
  );
}
