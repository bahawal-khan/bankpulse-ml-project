"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, BarChart3, FileSpreadsheet, Layers, LineChart as LineIcon, Percent, Sparkles, Target, Upload, User, Users } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { SegmentBars, TierDonut, TierLegend, TrendChart } from "@/components/charts";
import Typewriter from "@/components/Typewriter";
import { Card, EmptyState, Notice, Skeleton, Stat } from "@/components/ui";
import { dashboardData } from "@/lib/store";
import { dateTime, pct } from "@/lib/utils";
import type { BatchRecord } from "@/lib/types";

type D = Awaited<ReturnType<typeof dashboardData>>;

export default function Dashboard() {
  const { user } = useAuth();
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { dashboardData().then(setD).catch((e) => setErr(e.message)); }, []);
  const name = (user?.user_metadata?.full_name as string)?.split(" ")[0] || user?.email?.split("@")[0] || "there";

  const sum = d?.summary;
  const total = Number(sum?.total_predictions ?? 0);
  const tiers = { High: Number(sum?.tier_high ?? 0), Medium: Number(sum?.tier_medium ?? 0), Low: Number(sum?.tier_low ?? 0) };

  return (
    <>
      <PageHeader
        title={<>Hello, {name} <span className="inline-block origin-[70%_70%] animate-float">👋</span></>}
        subtitle={<Typewriter phrases={["Here is how your campaigns are looking.", "Upload a CSV to rank your next call list.", "Every score comes with a reason."]} />}
        action={<Link href="/predict" className="btn-primary"><Sparkles size={16} />New prediction</Link>}
      />
      {err && <Notice tone="bad">Could not load your data: {err}. Did you run database/schema.sql in Supabase?</Notice>}
      {!d && !err && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>}

      {d && total === 0 && (
        <EmptyState icon={BarChart3} title="No predictions yet" text="Run your first prediction and this dashboard fills up with charts, trends and segments."
          action={<div className="flex flex-wrap justify-center gap-3"><Link href="/predict" className="btn-primary"><Upload size={16} />Upload a CSV</Link><Link href="/predict" className="btn-ghost"><User size={16} />Score one customer</Link></div>} />
      )}

      {d && total > 0 && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Stat icon={Users} label="Customers scored" value={total} delay={0} />
            <Stat icon={FileSpreadsheet} label="Runs" value={Number(sum?.total_batches ?? 0)} tone="brand2" delay={0.05} />
            <Stat icon={Target} label="Predicted to subscribe" value={Number(sum?.predicted_subscribe ?? 0)} tone="good" hint={`${pct(Number(sum?.predicted_subscribe ?? 0) / total)} of all customers`} delay={0.1} />
            <Stat icon={Percent} label="Average probability" value={Number(sum?.avg_probability ?? 0) * 100} decimals={1} suffix="%" tone="warn" delay={0.15} />
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Activity, last 30 days" subtitle="Customers scored per day" className="lg:col-span-2">
              <TrendChart data={d.daily.map((r: { day: string; predictions: number; predicted_subscribe: number }) => ({ day: new Date(r.day).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), predictions: Number(r.predictions), predicted_subscribe: Number(r.predicted_subscribe) }))} />
            </Card>
            <Card title="Priority tiers" subtitle="All customers you scored"><TierDonut counts={tiers} /><TierLegend counts={tiers} /></Card>
            <Card title="Customer segments" subtitle="Bars: customers · line: average probability" className="lg:col-span-2">
              {d.segments.length ? <SegmentBars data={d.segments.map((s: { segment_id: number; customers: number; avg_probability: number }) => ({ segment: s.segment_id, customers: Number(s.customers), avg: Number(s.avg_probability) }))} /> : <p className="py-10 text-center text-sm text-mute">No segment data yet.</p>}
            </Card>
            <Card title="Recent runs" action={<Link href="/history" className="text-xs font-semibold text-brand hover:underline">View all</Link>}>
              <ul className="space-y-2">
                {d.recent.map((b: BatchRecord, i: number) => (
                  <motion.li key={b.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
                    <Link href="/history" className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface2">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">{b.source === "csv" ? <FileSpreadsheet size={16} /> : <User size={16} />}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{b.title}</span><span className="block text-xs text-mute">{dateTime(b.created_at)}</span></span>
                      <span className="text-xs font-semibold text-good">{b.tier_high} high</span>
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {[{ i: Upload, t: "1. Upload a CSV", d: "Use the sample file if you just want to look around.", h: "/predict" }, { i: Layers, t: "2. Read the ranking", d: "High tier customers are the ones to call first.", h: "/predict" }, { i: LineIcon, t: "3. Check the model", d: "See accuracy, segments and fairness checks.", h: "/model" }].map((x) => (
          <Link key={x.t} href={x.h} className="card card-hover group flex items-start gap-4 p-5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand2/10 text-brand2"><x.i size={20} /></span>
            <span><span className="flex items-center gap-1 font-semibold">{x.t}<ArrowRight size={14} className="transition group-hover:translate-x-1" /></span><span className="mt-0.5 block text-sm text-mute">{x.d}</span></span>
          </Link>
        ))}
      </div>
    </>
  );
}
