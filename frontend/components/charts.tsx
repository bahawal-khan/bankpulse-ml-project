"use client";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis, Legend, ComposedChart,
} from "recharts";
import { SEGMENT_COLOR, TIER_COLOR } from "@/lib/utils";

export function useChartColors() {
  const { resolvedTheme } = useTheme();
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  const dark = m && resolvedTheme === "dark";
  return {
    grid: dark ? "#25324a" : "#e2e8f0", text: dark ? "#94a3b8" : "#64748b", ink: dark ? "#edf2fa" : "#0f172a",
    tipBg: dark ? "#0e1421" : "#ffffff", tipBorder: dark ? "#25324a" : "#e2e8f0",
    brand: dark ? "#34d399" : "#059669", brand2: dark ? "#818cf8" : "#4f46e5", bad: dark ? "#f87171" : "#ef4444",
  };
}

function Tip({ active, payload, label, fmt }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }[]; label?: string | number; fmt?: (v: number | string, name?: string) => string }) {
  const c = useChartColors();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border px-3 py-2 text-xs shadow-xl" style={{ background: c.tipBg, borderColor: c.tipBorder, color: c.ink }}>
      {label !== undefined && <div className="mb-1 font-semibold">{label}</div>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-mute">{p.name}:</span>
          <span className="font-semibold">{fmt ? fmt(p.value as number, p.name) : String(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Donut of High / Medium / Low */
export function TierDonut({ counts, height = 240 }: { counts: Record<string, number>; height?: number }) {
  const c = useChartColors();
  const data = ["High", "Medium", "Low"].map((k) => ({ name: k, value: counts[k] ?? 0 }));
  const total = data.reduce((a, b) => a + b.value, 0);
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={3} stroke="none" animationDuration={900}>
            {data.map((d) => <Cell key={d.name} fill={TIER_COLOR[d.name]} />)}
          </Pie>
          <Tooltip content={<Tip fmt={(v) => `${Number(v).toLocaleString()} (${total ? ((Number(v) / total) * 100).toFixed(1) : 0}%)`} />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div><div className="text-2xl font-bold" style={{ color: c.ink }}>{total.toLocaleString()}</div><div className="text-xs text-mute">customers</div></div>
      </div>
    </div>
  );
}

export function TierLegend({ counts }: { counts: Record<string, number> }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
      {["High", "Medium", "Low"].map((k) => (
        <div key={k} className="rounded-xl bg-surface2 px-2 py-2">
          <div className="flex items-center justify-center gap-1.5 font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: TIER_COLOR[k] }} />{k}</div>
          <div className="mt-0.5 text-mute">{(counts[k] ?? 0).toLocaleString()} · {(((counts[k] ?? 0) / total) * 100).toFixed(0)}%</div>
        </div>
      ))}
    </div>
  );
}

/** Histogram of probabilities; bars right of the threshold are green */
export function ProbabilityHistogram({ probs, threshold, height = 240 }: { probs: number[]; threshold: number; height?: number }) {
  const c = useChartColors();
  const bins = Array.from({ length: 10 }, (_, i) => ({ range: `${i * 10}-${(i + 1) * 10}%`, from: i / 10, count: 0 }));
  probs.forEach((p) => { bins[Math.min(9, Math.floor(p * 10))].count++; });
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={bins} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="range" tick={{ fill: c.text, fontSize: 10 }} axisLine={false} tickLine={false} interval={0} tickFormatter={(v) => { const a = String(v).split("-")[0]; return a.endsWith("%") ? a : a + "%"; }} />
          <YAxis tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip content={<Tip fmt={(v) => `${v} customers`} />} cursor={{ fill: c.grid, opacity: 0.4 }} />
          <Bar dataKey="count" name="Customers" radius={[6, 6, 0, 0]} animationDuration={900}>
            {bins.map((b, i) => <Cell key={i} fill={b.from + 0.1 > threshold ? c.brand : c.brand2} fillOpacity={b.from + 0.1 > threshold ? 1 : 0.55} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Cumulative expected subscribers when calling customers in ranked order vs random order */
export function GainsChart({ probs, height = 260 }: { probs: number[]; height?: number }) {
  const c = useChartColors();
  const sorted = [...probs].sort((a, b) => b - a);
  const total = sorted.reduce((a, b) => a + b, 0) || 1;
  const n = sorted.length;
  const steps = Math.min(40, n);
  const data = [{ called: 0, ranked: 0, random: 0 }];
  let acc = 0, idx = 0;
  for (let s = 1; s <= steps; s++) {
    const upto = Math.round((s / steps) * n);
    while (idx < upto) acc += sorted[idx++];
    data.push({ called: Math.round((upto / n) * 100), ranked: +((acc / total) * 100).toFixed(1), random: Math.round((upto / n) * 100) });
  }
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="gainFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.brand} stopOpacity={0.45} /><stop offset="1" stopColor={c.brand} stopOpacity={0} /></linearGradient>
          </defs>
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="called" tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
          <YAxis tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" domain={[0, 100]} />
          <Tooltip content={<Tip label={undefined} fmt={(v) => `${v}%`} />} />
          <Legend wrapperStyle={{ fontSize: 12, color: c.text }} />
          <Area type="monotone" dataKey="ranked" name="Ranked by BankPulse" stroke={c.brand} strokeWidth={3} fill="url(#gainFill)" animationDuration={1200} />
          <Line type="linear" dataKey="random" name="Random calling" stroke={c.text} strokeDasharray="5 5" strokeWidth={2} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SegmentBars({ data, height = 240 }: { data: { segment: number; customers: number; avg?: number }[]; height?: number }) {
  const c = useChartColors();
  const rows = data.map((d) => ({ name: `Segment ${d.segment}`, customers: d.customers, avg: d.avg !== undefined ? +(d.avg * 100).toFixed(1) : undefined, seg: d.segment }));
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: c.text, fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
          <YAxis yAxisId="l" tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
          {rows.some((r) => r.avg !== undefined) && <YAxis yAxisId="r" orientation="right" tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />}
          <Tooltip content={<Tip />} cursor={{ fill: c.grid, opacity: 0.4 }} />
          <Bar yAxisId="l" dataKey="customers" name="Customers" radius={[8, 8, 0, 0]} animationDuration={900}>
            {rows.map((r) => <Cell key={r.seg} fill={SEGMENT_COLOR[r.seg % SEGMENT_COLOR.length]} />)}
          </Bar>
          {rows.some((r) => r.avg !== undefined) && <Line yAxisId="r" type="monotone" dataKey="avg" name="Avg. probability %" stroke={c.ink} strokeWidth={2} dot={{ r: 4 }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({ data, height = 260 }: { data: { day: string; predictions: number; predicted_subscribe: number }[]; height?: number }) {
  const c = useChartColors();
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="t1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.brand2} stopOpacity={0.4} /><stop offset="1" stopColor={c.brand2} stopOpacity={0} /></linearGradient>
            <linearGradient id="t2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.brand} stopOpacity={0.5} /><stop offset="1" stopColor={c.brand} stopOpacity={0} /></linearGradient>
          </defs>
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="day" tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip content={<Tip />} />
          <Legend wrapperStyle={{ fontSize: 12, color: c.text }} />
          <Area type="monotone" dataKey="predictions" name="Customers scored" stroke={c.brand2} strokeWidth={2.5} fill="url(#t1)" animationDuration={1100} />
          <Area type="monotone" dataKey="predicted_subscribe" name="Predicted to subscribe" stroke={c.brand} strokeWidth={2.5} fill="url(#t2)" animationDuration={1100} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal bars; used for model AUC, SHAP importance, reason frequency */
export function HBars({ data, height, color, unit = "", decimals = 3, domain, highlight }: {
  data: { name: string; value: number }[]; height?: number; color?: string; unit?: string; decimals?: number; domain?: [number | "auto", number | "auto"]; highlight?: string;
}) {
  const c = useChartColors();
  const h = height ?? Math.max(160, data.length * 38 + 20);
  return (
    <div style={{ height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 4, bottom: 0 }}>
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} domain={domain ?? [0, "auto"]} unit={unit} />
          <YAxis type="category" dataKey="name" width={120} tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<Tip fmt={(v) => `${Number(v).toFixed(decimals)}${unit}`} />} cursor={{ fill: c.grid, opacity: 0.4 }} />
          <Bar dataKey="value" name="Value" radius={[0, 8, 8, 0]} animationDuration={900} label={{ position: "right", fill: c.text, fontSize: 11, formatter: (v: unknown) => Number(v).toFixed(decimals) }}>
            {data.map((d) => <Cell key={d.name} fill={highlight && d.name === highlight ? c.brand : color ?? c.brand2} fillOpacity={highlight && d.name !== highlight ? 0.55 : 1} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Diverging SHAP bars: green pushes towards "subscribe", red away */
export function ShapBars({ reasons }: { reasons: { label: string; value: string; contribution: number }[] }) {
  const c = useChartColors();
  const data = [...reasons].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)).map((r) => ({ name: `${r.label}: ${r.value}`, value: +r.contribution.toFixed(3) }));
  const max = Math.max(0.1, ...data.map((d) => Math.abs(d.value)));
  return (
    <div style={{ height: Math.max(180, data.length * 46 + 30) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 4, bottom: 0 }}>
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" domain={[-max * 1.15, max * 1.15]} tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => Number(v).toFixed(2)} tickCount={5} />
          <YAxis type="category" dataKey="name" width={150} tick={{ fill: c.text, fontSize: 11 }} axisLine={false} tickLine={false} />
          <ReferenceLine x={0} stroke={c.text} />
          <Tooltip content={<Tip fmt={(v) => `${Number(v) > 0 ? "+" : ""}${v} log-odds`} />} cursor={{ fill: c.grid, opacity: 0.4 }} />
          <Bar dataKey="value" name="Effect" radius={6} animationDuration={1000}>
            {data.map((d, i) => <Cell key={i} fill={d.value >= 0 ? "#10b981" : "#ef4444"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Semi-circle gauge for a probability, with the decision threshold marked */
export function Gauge({ value, threshold, tier }: { value: number; threshold: number; tier: string }) {
  const c = useChartColors();
  const R = 90, C = Math.PI * R;
  const color = TIER_COLOR[tier];
  const ang = (p: number) => Math.PI * (1 - p);
  const tx = 110 + (R + 8) * Math.cos(ang(threshold)), ty = 110 - (R + 8) * Math.sin(ang(threshold));
  const tx2 = 110 + (R - 12) * Math.cos(ang(threshold)), ty2 = 110 - (R - 12) * Math.sin(ang(threshold));
  return (
    <div className="relative mx-auto w-full max-w-[280px]">
      <svg viewBox="0 0 220 130" className="w-full">
        <path d="M20 110 A90 90 0 0 1 200 110" fill="none" stroke={c.grid} strokeWidth="16" strokeLinecap="round" />
        <path d="M20 110 A90 90 0 0 1 200 110" fill="none" stroke={color} strokeWidth="16" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - value)} style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(.22,1,.36,1)" }} />
        <line x1={tx2} y1={ty2} x2={tx} y2={ty} stroke={c.ink} strokeWidth="2.5" strokeLinecap="round" />
        <text x={tx} y={ty - 6} textAnchor="middle" fontSize="8" fill={c.text}>decision line</text>
      </svg>
      <div className="absolute inset-x-0 bottom-1 text-center">
        <div className="text-4xl font-extrabold tracking-tight" style={{ color }}>{(value * 100).toFixed(1)}%</div>
        <div className="text-xs text-mute">chance to subscribe</div>
      </div>
    </div>
  );
}
