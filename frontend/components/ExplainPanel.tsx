"use client";
import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Layers, Info } from "lucide-react";
import { Gauge, ShapBars } from "./charts";
import Typewriter from "./Typewriter";
import { Card, TierBadge } from "./ui";
import { singleNarrative } from "@/lib/analysis";
import { pct, SEGMENT_COLOR, TIER_TEXT } from "@/lib/utils";
import type { Prediction } from "@/lib/types";

export default function ExplainPanel({ p }: { p: Prediction }) {
  const narrative = singleNarrative(p);
  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <Gauge value={p.probability} threshold={p.threshold} tier={p.tier} />
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <TierBadge tier={p.tier} className="!text-sm !px-3 !py-1" />
          <span className="chip">{p.prediction === "subscribe" ? "Predicted: subscribe" : "Predicted: not subscribe"}</span>
        </div>
        <p className="mt-3 text-center text-sm text-mute">{TIER_TEXT[p.tier]}</p>
        <div className="mt-5 grid grid-cols-2 gap-3 text-center text-xs">
          <div className="rounded-xl bg-surface2 p-3"><div className="text-lg font-bold">{pct(p.base_rate)}</div><div className="text-mute">average customer</div></div>
          <div className="rounded-xl bg-surface2 p-3"><div className="text-lg font-bold">{pct(p.threshold)}</div><div className="text-mute">decision threshold</div></div>
        </div>
        {p.segment && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white" style={{ background: SEGMENT_COLOR[p.segment.id % SEGMENT_COLOR.length] }}><Layers size={16} /></span>
            <div><div className="font-semibold">Customer segment {p.segment.id}</div>
              <div className="text-xs text-mute">{p.segment.share_pct != null && `${p.segment.share_pct}% of customers · `}{p.segment.subscription_rate_pct != null && `subscribes at ${p.segment.subscription_rate_pct}%`}{p.segment.lift_vs_overall != null && ` · ${p.segment.lift_vs_overall}× average`}</div></div>
          </div>
        )}
      </Card>

      <div className="space-y-5 lg:col-span-3">
        <Card title="In plain words" subtitle="Generated from the model's explanation">
          <p className="min-h-[5.5rem] text-[15px] leading-relaxed"><Typewriter phrases={[narrative]} loop={false} speed={14} /></p>
        </Card>
        <Card title="Why this score?" subtitle="Green bars push towards “subscribe”, red bars push away (SHAP, log-odds)">
          <ShapBars reasons={p.reasons} />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {p.reasons.map((r, i) => (
              <motion.div key={r.feature} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.07 }}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface2/50 px-3 py-2 text-sm">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${r.direction === "increases" ? "bg-good/15 text-good" : "bg-bad/15 text-bad"}`}>{r.direction === "increases" ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}</span>
                <div className="min-w-0"><div className="truncate font-medium">{r.label}: {r.value}</div><div className="text-xs text-mute">{r.direction === "increases" ? "raises" : "lowers"} the chance</div></div>
              </motion.div>
            ))}
          </div>
          <p className="mt-4 flex gap-2 text-xs text-mute"><Info size={14} className="mt-0.5 shrink-0" />Explanations show how the model uses the data. They describe correlation in past campaigns, not a cause for this person.</p>
        </Card>
      </div>
    </div>
  );
}
