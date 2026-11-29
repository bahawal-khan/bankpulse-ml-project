"use client";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import CountUp from "./CountUp";
import { cn, TIER_COLOR } from "@/lib/utils";

export function Stat({ icon: Icon, label, value, text, decimals = 0, suffix = "", prefix = "", hint, tone = "brand", delay = 0 }: {
  icon: LucideIcon; label: string; value: number; text?: string; decimals?: number; suffix?: string; prefix?: string; hint?: string; tone?: "brand" | "good" | "warn" | "bad" | "brand2"; delay?: number;
}) {
  const color = { brand: "text-brand bg-brand/10", good: "text-good bg-good/10", warn: "text-warn bg-warn/10", bad: "text-bad bg-bad/10", brand2: "text-brand2 bg-brand2/10" }[tone];
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.5 }} className="card card-hover p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-mute">{label}</span>
        <span className={cn("grid h-9 w-9 place-items-center rounded-xl", color)}><Icon size={18} /></span>
      </div>
      <div className="mt-3 text-3xl font-bold tracking-tight">
        {text ?? <CountUp to={value} decimals={decimals} suffix={suffix} prefix={prefix} />}
      </div>
      {hint && <p className="mt-1 text-xs text-mute">{hint}</p>}
    </motion.div>
  );
}

export function TierBadge({ tier, className }: { tier: string; className?: string }) {
  const c = TIER_COLOR[tier] ?? "#94a3b8";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", className)} style={{ background: `${c}22`, color: c }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />{tier}
    </span>
  );
}

export function Card({ title, subtitle, action, children, className }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("card p-5", className)}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h3 className="font-semibold tracking-tight">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-mute">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Skeleton({ className }: { className?: string }) { return <div className={cn("skeleton", className)} />; }

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="relative mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-brand/10 text-brand">
        <span className="absolute inset-0 animate-pulseRing rounded-2xl border border-brand/40" />
        <Icon size={28} />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-mute">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "bad" | "good"; children: ReactNode }) {
  const c = { warn: "border-warn/40 bg-warn/10", bad: "border-bad/40 bg-bad/10", good: "border-good/40 bg-good/10" }[tone];
  return <div className={cn("rounded-xl border px-4 py-3 text-sm", c)}>{children}</div>;
}
