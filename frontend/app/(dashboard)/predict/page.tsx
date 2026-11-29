"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Download, FileSpreadsheet, Loader2, RotateCcw, Sparkles, UploadCloud, User, Wand2 } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import BatchResults from "@/components/BatchResults";
import ExplainPanel from "@/components/ExplainPanel";
import { Card, Notice } from "@/components/ui";
import { getHealth, getModel, predictBatch, predictOne, sampleCsvUrl } from "@/lib/api";
import { saveBatch, saveSingle } from "@/lib/store";
import { cn, FEATURE_LABEL, parseCsv, SAMPLE_CUSTOMER } from "@/lib/utils";
import type { BatchResult, Customer, Prediction } from "@/lib/types";

const CHOICES: Record<string, string[]> = {
  job: ["admin.", "blue-collar", "entrepreneur", "housemaid", "management", "retired", "self-employed", "services", "student", "technician", "unemployed", "unknown"],
  marital: ["divorced", "married", "single"], education: ["primary", "secondary", "tertiary", "unknown"],
  default: ["no", "yes"], housing: ["no", "yes"], loan: ["no", "yes"], contact: ["cellular", "telephone", "unknown"],
  month: ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], poutcome: ["failure", "other", "success", "unknown"],
};
const RANGES: Record<string, [number, number]> = { age: [18, 100], balance: [-20000, 1000000], day: [1, 31], campaign: [1, 100], pdays: [-1, 1000], previous: [0, 300] };
const HINT: Record<string, string> = { balance: "Average yearly balance, euros", pdays: "-1 means never contacted before", day: "Day of month of last contact", campaign: "Contacts in this campaign, incl. this one", previous: "Contacts before this campaign", poutcome: "Result of the previous campaign" };
const ORDER = ["age", "job", "marital", "education", "default", "balance", "housing", "loan", "contact", "day", "month", "campaign", "pdays", "previous", "poutcome"];
const PRESETS: { name: string; c: Customer }[] = [
  { name: "Example customer", c: SAMPLE_CUSTOMER as Customer },
  { name: "Returning, cellular", c: { ...SAMPLE_CUSTOMER, age: 34, job: "technician", marital: "single", balance: 3200, contact: "cellular", month: "mar", campaign: 1, pdays: 90, previous: 2, poutcome: "success" } as Customer },
  { name: "Cold call, in debt", c: { ...SAMPLE_CUSTOMER, age: 29, job: "blue-collar", education: "secondary", balance: -150, housing: "yes", loan: "yes", contact: "unknown", month: "may", campaign: 6, poutcome: "unknown" } as Customer },
];

export default function PredictPage() {
  const [tab, setTab] = useState<"single" | "csv">("single");
  const [threshold, setThreshold] = useState(0.3935);
  const [online, setOnline] = useState<"checking" | "ok" | "slow">("checking");

  useEffect(() => {
    getHealth().then((h) => setOnline(h.model_loaded ? "ok" : "slow")).catch(() => setOnline("slow"));
    getModel().then((m) => setThreshold(m.threshold)).catch(() => {});
  }, []);

  return (
    <>
      <PageHeader title="Predict" subtitle="Score one customer, or upload a CSV and get a ranked call list."
        action={<span className="chip">{online === "checking" ? <><Loader2 size={12} className="animate-spin" />Connecting to model…</> : online === "ok" ? <><span className="h-2 w-2 animate-pulse rounded-full bg-good" />Model online</> : <><span className="h-2 w-2 rounded-full bg-warn" />Model waking up</>}</span>} />
      <div className="mb-6 inline-flex rounded-xl border border-line bg-surface p-1 text-sm font-semibold">
        {([["single", "Single customer", User], ["csv", "Upload CSV", FileSpreadsheet]] as const).map(([k, l, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("relative flex items-center gap-2 rounded-lg px-4 py-2 transition", tab === k ? "text-white" : "text-mute hover:text-ink")}>
            {tab === k && <motion.span layoutId="tab" className="absolute inset-0 rounded-lg bg-gradient-to-r from-emerald-600 to-indigo-600" />}
            <span className="relative flex items-center gap-2"><Icon size={16} />{l}</span>
          </button>
        ))}
      </div>
      {tab === "single" ? <Single /> : <Csv threshold={threshold} />}
    </>
  );
}

/* ------------------------------------------------------------------ single */
function Single() {
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(SAMPLE_CUSTOMER).map(([k, v]) => [k, String(v)])));
  const [res, setRes] = useState<Prediction | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState<"" | "ok" | "fail">("");
  const resRef = useRef<HTMLDivElement>(null);

  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  const load = (c: Customer) => { setF(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, String(v)]))); setRes(null); setErr(""); };

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setSaved(""); setBusy(true);
    const c = Object.fromEntries(ORDER.map((k) => [k, k in RANGES ? Number(f[k]) : f[k]])) as unknown as Customer;
    for (const k of Object.keys(RANGES)) {
      const v = Number((c as unknown as Record<string, number>)[k]); const [lo, hi] = RANGES[k];
      if (!Number.isFinite(v) || v < lo || v > hi) { setErr(`${FEATURE_LABEL[k]} must be a number between ${lo} and ${hi}.`); setBusy(false); return; }
    }
    try {
      const p = await predictOne(c);
      setRes(p);
      setTimeout(() => resRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
      saveSingle(c, p).then(() => setSaved("ok")).catch(() => setSaved("fail"));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <Card title="Customer details" subtitle="All 15 facts are known before the call. Call duration is never used."
        action={<div className="flex flex-wrap gap-1.5">{PRESETS.map((p) => <button key={p.name} type="button" onClick={() => load(p.c)} className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-mute transition hover:border-brand hover:text-brand">{p.name}</button>)}</div>}>
        <form onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ORDER.map((k) => (
              <div key={k}>
                <label className="label" htmlFor={k}>{FEATURE_LABEL[k]}</label>
                {CHOICES[k] ? (
                  <select id={k} className="input" value={f[k]} onChange={(e) => set(k, e.target.value)}>{CHOICES[k].map((o) => <option key={o} value={o}>{o}</option>)}</select>
                ) : (
                  <input id={k} type="number" className="input" value={f[k]} min={RANGES[k][0]} max={RANGES[k][1]} onChange={(e) => set(k, e.target.value)} required />
                )}
                {HINT[k] && <p className="mt-1 text-[11px] text-mute">{HINT[k]}</p>}
              </div>
            ))}
          </div>
          {err && <div className="mt-4"><Notice tone="bad">{err}</Notice></div>}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button className="btn-primary px-6 py-3" disabled={busy}>{busy ? <><Loader2 className="animate-spin" size={18} />Scoring…</> : <><Wand2 size={18} />Predict and explain</>}</button>
            <button type="button" onClick={() => load(SAMPLE_CUSTOMER as Customer)} className="btn-ghost"><RotateCcw size={15} />Reset</button>
            {saved === "ok" && <span className="flex items-center gap-1.5 text-sm text-good"><CheckCircle2 size={16} />Saved to history</span>}
            {saved === "fail" && <span className="text-sm text-warn">Prediction shown, but it could not be saved to history.</span>}
          </div>
        </form>
      </Card>
      <div ref={resRef} className="scroll-mt-20">
        <AnimatePresence>{res && <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}><ExplainPanel p={res} /></motion.div>}</AnimatePresence>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ csv */
const REQUIRED = ORDER;
const STEPS = ["Reading your file", "Scoring customers", "Explaining each score", "Building your charts"];

function Csv({ threshold }: { threshold: number }) {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<BatchResult | null>(null);
  const [saved, setSaved] = useState<"" | "ok" | "fail">("");
  const [batchId, setBatchId] = useState<string | null>(null);
  const inp = useRef<HTMLInputElement>(null);
  const out = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1400);
    return () => clearInterval(t);
  }, [busy]);

  const pick = useCallback(async (f: File | undefined | null) => {
    if (!f) return;
    setErr(""); setRes(null); setSaved(""); setMissing([]);
    if (!/\.csv$/i.test(f.name)) { setErr("Please choose a .csv file."); return; }
    if (f.size > 4 * 1024 * 1024) { setErr("This file is larger than 4 MB. Split it into smaller files."); return; }
    const parsed = parseCsv(await f.text());
    if (!parsed.length) { setErr("The file has no data rows."); return; }
    if (parsed.length > 5000) { setErr(`The file has ${parsed.length.toLocaleString()} rows. The limit is 5,000.`); return; }
    setMissing(REQUIRED.filter((c) => !(c in parsed[0])));
    setFile(f); setRows(parsed);
  }, []);

  async function run() {
    if (!file) return;
    setBusy(true); setStep(0); setErr(""); setRes(null); setSaved("");
    try {
      const r = await predictBatch(file);
      setRes(r);
      saveBatch(file.name, r, rows).then((id) => { setSaved("ok"); setBatchId(id); }).catch(() => setSaved("fail"));
      setTimeout(() => out.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
            onClick={() => inp.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && inp.current?.click()}
            className={cn("card flex cursor-pointer flex-col items-center justify-center border-2 border-dashed px-6 py-14 text-center transition", drag ? "scale-[1.01] border-brand bg-brand/5" : "hover:border-brand/60")}
          >
            <input ref={inp} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            <motion.div animate={{ y: drag ? -6 : 0 }} className="grid h-16 w-16 place-items-center rounded-2xl bg-brand/10 text-brand"><UploadCloud size={30} /></motion.div>
            {file ? (
              <><div className="mt-4 text-lg font-semibold">{file.name}</div>
                <div className="mt-1 text-sm text-mute">{rows.length.toLocaleString()} customers · {(file.size / 1024).toFixed(0)} KB · click to choose another file</div></>
            ) : (
              <><div className="mt-4 text-lg font-semibold">Drop your CSV here</div><div className="mt-1 text-sm text-mute">or click to browse · up to 5,000 rows · 4 MB</div></>
            )}
          </div>
          {missing.length > 0 && <div className="mt-4"><Notice tone="bad"><b>Missing columns:</b> {missing.join(", ")}. Add them and upload again.</Notice></div>}
          {err && <div className="mt-4"><Notice tone="bad">{err}</Notice></div>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button onClick={run} disabled={!file || busy || missing.length > 0} className="btn-primary px-6 py-3">{busy ? <><Loader2 className="animate-spin" size={18} />Working…</> : <><Sparkles size={18} />Predict and explain</>}</button>
            <a href={sampleCsvUrl} className="btn-ghost"><Download size={16} />Download sample CSV</a>
            {saved === "ok" && <span className="flex items-center gap-1.5 text-sm text-good"><CheckCircle2 size={16} />Saved to history</span>}
            {saved === "fail" && <span className="text-sm text-warn">Results shown, but saving to history failed.</span>}
          </div>
        </div>
        <Card title="Required columns" subtitle="Any letter case. Extra columns are ignored.">
          <div className="flex flex-wrap gap-1.5">{REQUIRED.map((c) => <span key={c} className={cn("rounded-md border px-2 py-0.5 font-mono text-[11px]", file && !missing.includes(c) ? "border-good/40 bg-good/10 text-good" : "border-line bg-surface2 text-mute")}>{c}</span>)}</div>
          <p className="mt-3 text-xs text-mute">Optional: <span className="font-mono">customer_id</span> (shown in the results). Separator can be comma or semicolon.</p>
        </Card>
      </div>

      <AnimatePresence>
        {busy && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card p-6">
            <div className="flex items-center gap-3"><Loader2 className="animate-spin text-brand" /><div className="font-semibold">{STEPS[step]}…</div></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface2"><motion.div className="h-full rounded-full bg-gradient-to-r from-brand to-brand2" animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }} transition={{ duration: 0.6 }} /></div>
            <p className="mt-3 text-xs text-mute">The first request after a quiet period can take 10 to 20 seconds while the model wakes up.</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div ref={out} className="scroll-mt-20">
        {res && file && <BatchResults title={file.name.replace(/\.csv$/i, "")} rows={res.rows} errors={res.errors} threshold={threshold} inputs={rows} batchId={batchId} saved={saved === "ok"} />}
      </div>
    </div>
  );
}
