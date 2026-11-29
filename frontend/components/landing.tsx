"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, BarChart3, Brain, CheckCircle2, ChevronDown, FileDown, FileSpreadsheet, Layers, LineChart, Lock, PhoneCall,
  Scale, Search, ShieldCheck, Sparkles, Target, Upload, Users, Wand2, Zap, History, MousePointerClick, Moon,
} from "lucide-react";
import Typewriter from "./Typewriter";
import Reveal from "./Reveal";
import CountUp from "./CountUp";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ HERO */
function HeroPreview() {
  const bars = [
    { l: "Contact: cellular", v: 78, up: true }, { l: "Previous outcome: success", v: 62, up: true },
    { l: "Month: may", v: 41, up: false }, { l: "Housing loan: yes", v: 30, up: false },
  ];
  return (
    <motion.div initial={{ opacity: 0, y: 30, rotate: 1 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.3, duration: 0.8 }} className="relative mx-auto w-full max-w-[520px]">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-tr from-brand/30 via-brand2/20 to-transparent blur-3xl" />
      <div className="card animate-float overflow-hidden p-5 shadow-glow">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-bad" /><span className="h-2.5 w-2.5 rounded-full bg-warn" /><span className="h-2.5 w-2.5 rounded-full bg-good" /></div>
          <span className="chip"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-good" />Live scoring</span>
        </div>
        <div className="mt-4 grid grid-cols-5 gap-4">
          <div className="col-span-2 grid place-items-center">
            <div className="relative h-32 w-32">
              <svg viewBox="0 0 120 120" className="-rotate-90">
                <circle cx="60" cy="60" r="50" fill="none" stroke="rgb(var(--line))" strokeWidth="12" />
                <motion.circle cx="60" cy="60" r="50" fill="none" stroke="#10b981" strokeWidth="12" strokeLinecap="round" strokeDasharray={314}
                  initial={{ strokeDashoffset: 314 }} animate={{ strokeDashoffset: 314 * (1 - 0.74) }} transition={{ delay: 0.9, duration: 1.6, ease: "easeOut" }} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center"><div><div className="text-2xl font-extrabold text-good">74%</div><div className="text-[10px] text-mute">likely yes</div></div></div>
            </div>
            <span className="mt-2 rounded-full bg-good/15 px-3 py-1 text-xs font-semibold text-good">High priority</span>
          </div>
          <div className="col-span-3 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-mute">Why this score?</div>
            {bars.map((b, i) => (
              <div key={b.l}>
                <div className="mb-1 flex justify-between text-[11px]"><span>{b.l}</span><span className={b.up ? "text-good" : "text-bad"}>{b.up ? "+" : "-"}{b.v / 100}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-surface2">
                  <motion.div className={cn("h-full rounded-full", b.up ? "bg-good" : "bg-bad")} initial={{ width: 0 }} animate={{ width: `${b.v}%` }} transition={{ delay: 1 + i * 0.15, duration: 0.9 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
          {[["High", "#10b981", "18%"], ["Medium", "#f59e0b", "27%"], ["Low", "#94a3b8", "55%"]].map(([t, c, v]) => (
            <div key={t} className="rounded-xl bg-surface2 py-2"><div className="font-bold" style={{ color: c }}>{v}</div><div className="text-mute">{t}</div></div>
          ))}
        </div>
      </div>
      <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.4 }} className="card absolute -bottom-5 -left-3 hidden items-center gap-2 px-3 py-2 text-xs shadow-glow sm:flex">
        <ShieldCheck size={16} className="text-brand" /> No call-duration leakage
      </motion.div>
      <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.6 }} className="card absolute -right-3 -top-4 hidden items-center gap-2 px-3 py-2 text-xs shadow-glow sm:flex">
        <Sparkles size={16} className="text-brand2" /> Explained with SHAP
      </motion.div>
      <p className="mt-6 text-center text-[11px] text-mute">Illustration of the product. Numbers on this card are an example.</p>
    </motion.div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-28 sm:pt-32">
      <div className="bg-grid absolute inset-0 -z-10" />
      <div className="absolute -left-24 top-10 -z-10 h-72 w-72 animate-float rounded-full bg-brand/20 blur-3xl" />
      <div className="absolute -right-24 top-40 -z-10 h-80 w-80 animate-float rounded-full bg-brand2/20 blur-3xl [animation-delay:2s]" />
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 sm:px-6 lg:grid-cols-2">
        <div>
          <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="chip"><Zap size={13} className="text-brand" /> Machine learning for term-deposit campaigns</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Know who will say <span className="grad-text">yes</span> before you pick up the phone.
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-5 min-h-[3.5rem] max-w-xl text-lg text-mute sm:min-h-[1.75rem]">
            <Typewriter phrases={["Upload a customer CSV and get a ranked call list in seconds.", "See exactly why every customer got their score.", "Stop wasting calls on customers who will say no.", "Fair, explainable and built for real call teams."]} />
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="mt-8 flex flex-wrap gap-3">
            <Link href="/login?mode=signup" className="btn-primary px-6 py-3 text-base">Start predicting <ArrowRight size={18} /></Link>
            <a href="#solution" className="btn-ghost px-6 py-3 text-base">See how it works</a>
          </motion.div>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-4">
            {[{ v: 45211, l: "customer records studied", d: 0, s: "" }, { v: 0.81, l: "test ROC-AUC", d: 2, s: "" }, { v: 15, l: "inputs, no duration", d: 0, s: "" }].map((x) => (
              <div key={x.l}><div className="text-2xl font-extrabold sm:text-3xl"><CountUp to={x.v} decimals={x.d} suffix={x.s} /></div><div className="mt-0.5 text-xs text-mute">{x.l}</div></div>
            ))}
          </div>
        </div>
        <HeroPreview />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ MARQUEE */
export function Marquee() {
  const items = ["Leakage-free pipeline", "Explainable with SHAP", "Fairness audited", "Customer segments (K-Means)", "CSV up to 5,000 rows", "PDF and Word reports", "Dark and light mode", "Private by design"];
  return (
    <div className="border-y border-line bg-surface py-4">
      <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
        <div className="flex w-max animate-marquee gap-10 pr-10">
          {[...items, ...items].map((t, i) => (<span key={i} className="flex items-center gap-2 whitespace-nowrap text-sm font-medium text-mute"><CheckCircle2 size={15} className="text-brand" />{t}</span>))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ PROBLEM */
export function Problem() {
  const items = [
    { icon: PhoneCall, t: "Most calls end in no", d: "In the bank's own campaign data, only about 1 in 9 contacted customers subscribed to the term deposit (11.7%)." },
    { icon: Users, t: "Every call costs time", d: "Agents are paid per hour, not per success. Calling everyone in a random order burns hours on customers who were never going to say yes." },
    { icon: Search, t: "Scores nobody can trust", d: "A black-box number is hard to use. Managers need to know why a customer is ranked high, and whether the model treats groups fairly." },
  ];
  return (
    <section id="problem" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6">
      <Reveal className="mx-auto max-w-2xl text-center">
        <span className="chip">The problem</span>
        <h2 className="section-title mt-4">Telemarketing is a numbers game. Most of the numbers are wasted.</h2>
        <p className="mt-4 text-mute">A Portuguese bank phoned thousands of customers to sell a term deposit. We used that public data to ask: can we tell, before the call, who is worth calling first?</p>
      </Reveal>
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {items.map((x, i) => (
          <Reveal key={x.t} delay={i * 0.1}>
            <div className="card card-hover h-full p-6">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-bad/10 text-bad"><x.icon size={22} /></div>
              <h3 className="mt-5 text-lg font-semibold">{x.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-mute">{x.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ SOLUTION (interactive dots) */
const YES_RANDOM = [4, 13, 22, 31, 38, 47, 55, 63, 71, 79, 88, 96];
const YES_RANKED = [0, 1, 2, 4, 5, 7, 8, 11, 14, 19, 27, 41];

export function Solution() {
  const [ranked, setRanked] = useState(false);
  const [calls, setCalls] = useState(30);
  const yesSet = useMemo(() => new Set(ranked ? YES_RANKED : YES_RANDOM), [ranked]);
  const found = Array.from(yesSet).filter((p) => p < calls).length;
  return (
    <section id="solution" className="scroll-mt-20 bg-surface2/60 py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
        <Reveal>
          <span className="chip">The solution</span>
          <h2 className="section-title mt-4">Rank every customer. Call the best ones first.</h2>
          <p className="mt-4 text-mute">BankPulse turns 15 facts you already know about a customer (age, job, balance, past campaign result and so on) into a probability between 0% and 100%. Sort by that probability and your agents start with the customers most likely to subscribe.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {["Works before the call: the call duration is never used, because you only know it afterwards.", "Gives a High, Medium or Low priority tier for every customer.", "Explains each score in plain words, with the factors that pushed it up or down."].map((t) => (
              <li key={t} className="flex gap-3"><CheckCircle2 className="mt-0.5 shrink-0 text-brand" size={18} />{t}</li>
            ))}
          </ul>
          <Link href="/login?mode=signup" className="btn-primary mt-8">Try it with your own CSV <ArrowRight size={16} /></Link>
        </Reveal>
        <Reveal delay={0.15}>
          <div className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-line bg-surface2 p-1 text-sm font-semibold">
                {[{ k: false, l: "Random order" }, { k: true, l: "BankPulse order" }].map((o) => (
                  <button key={o.l} onClick={() => setRanked(o.k)} className={cn("rounded-lg px-3 py-1.5 transition", ranked === o.k ? "bg-brand text-white shadow" : "text-mute hover:text-ink")}>{o.l}</button>
                ))}
              </div>
              <div className="text-right"><div className="text-3xl font-extrabold text-brand">{found}</div><div className="text-xs text-mute">customers who said yes in your first {calls} calls</div></div>
            </div>
            <div className="mt-5 grid grid-cols-10 gap-1.5 sm:gap-2">
              {Array.from({ length: 100 }, (_, pos) => {
                const yes = yesSet.has(pos); const lit = pos < calls;
                return (
                  <motion.div key={`${ranked}-${pos}`} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: pos * 0.004, type: "spring", stiffness: 300, damping: 20 }}
                    className={cn("aspect-square rounded-full transition-colors duration-300", yes ? "bg-good" : "bg-line", !lit && "opacity-25")} />
                );
              })}
            </div>
            <div className="mt-5">
              <label className="flex items-center justify-between text-xs font-semibold text-mute"><span>Calls made</span><span className="text-ink">{calls} of 100</span></label>
              <input type="range" min={10} max={100} step={5} value={calls} onChange={(e) => setCalls(+e.target.value)} className="mt-2 w-full accent-[rgb(var(--brand))]" aria-label="Number of calls made" />
            </div>
            <p className="mt-3 text-[11px] text-mute"><span className="mr-2 inline-block h-2 w-2 rounded-full bg-good" />= customer who subscribes (12 of every 100, matching the 11.7% base rate). Simplified illustration. A real ranking is never perfect, see the Model page for real results.</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ HOW IT WORKS */
export function How() {
  const steps = [
    { icon: Upload, t: "1. Upload", d: "Drop a CSV with the 15 customer columns, or fill in one customer by hand." },
    { icon: Brain, t: "2. Score", d: "An XGBoost model trained on 45,211 real calls estimates every customer's chance to subscribe." },
    { icon: Wand2, t: "3. Explain", d: "SHAP shows which facts pushed each score up or down, in plain words." },
    { icon: Target, t: "4. Act", d: "Call High priority first, export the ranked list or a PDF / Word report." },
  ];
  return (
    <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6">
      <Reveal className="mx-auto max-w-2xl text-center"><span className="chip">How it works</span><h2 className="section-title mt-4">From spreadsheet to call list in four steps</h2></Reveal>
      <div className="relative mt-14 grid gap-6 md:grid-cols-4">
        <div className="absolute left-[12%] right-[12%] top-10 hidden h-px bg-gradient-to-r from-transparent via-brand/50 to-transparent md:block" />
        {steps.map((s, i) => (
          <Reveal key={s.t} delay={i * 0.12}>
            <div className="relative text-center">
              <div className="relative z-10 mx-auto grid h-20 w-20 place-items-center rounded-3xl border border-line bg-surface text-brand shadow-card transition hover:scale-110 hover:shadow-glow"><s.icon size={30} /></div>
              <h3 className="mt-5 text-lg font-semibold">{s.t}</h3>
              <p className="mx-auto mt-2 max-w-[16rem] text-sm text-mute">{s.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ FEATURES */
export function Features() {
  const f = [
    { icon: Target, t: "Single customer scoring", d: "Fill a short form and see the probability, tier and a typed explanation instantly." },
    { icon: FileSpreadsheet, t: "CSV batch up to 5,000 rows", d: "Bad rows are reported with the reason instead of failing the whole file." },
    { icon: BarChart3, t: "Charts that tell the story", d: "Tier split, probability spread, gains curve, segments and top drivers in one view." },
    { icon: Brain, t: "Explainable by design", d: "Every prediction comes with the factors that raised or lowered it." },
    { icon: Layers, t: "Customer segments", d: "K-Means groups customers into 4 behaviour segments with their own subscription rates." },
    { icon: History, t: "History in your account", d: "Every run is saved to your private database. Reopen, compare or delete it." },
    { icon: FileDown, t: "PDF, Word and CSV export", d: "Share a clean report with your manager or download the scored list." },
    { icon: Moon, t: "Dark, light and mobile", d: "Designed for desktop, tablet and phone, with a theme that follows your device." },
  ];
  return (
    <section id="features" className="scroll-mt-20 bg-surface2/60 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <Reveal className="mx-auto max-w-2xl text-center"><span className="chip">Features</span><h2 className="section-title mt-4">Everything a call team needs, nothing it doesn&apos;t</h2></Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {f.map((x, i) => (
            <Reveal key={x.t} delay={(i % 4) * 0.08}>
              <div className="card card-hover group h-full p-6">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand/10 text-brand transition group-hover:bg-brand group-hover:text-white"><x.icon size={20} /></div>
                <h3 className="mt-4 font-semibold">{x.t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-mute">{x.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ EXPLAIN SHOWCASE */
export function ExplainShowcase() {
  const rows = [
    { l: "Contact channel: cellular", v: 0.29 }, { l: "Previous campaign: success", v: 0.24 }, { l: "Age: 41", v: 0.08 },
    { l: "Month: may", v: -0.21 }, { l: "Housing loan: yes", v: -0.14 }, { l: "Balance: low", v: -0.06 },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <Reveal className="order-2 lg:order-1">
          <div className="card p-6">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Why did this customer get 38%?</h3><span className="chip">Example</span></div>
            <div className="mt-5 space-y-3.5">
              {rows.map((r, i) => (
                <div key={r.l} className="grid grid-cols-[1fr_1.2fr] items-center gap-3 text-xs sm:text-sm">
                  <span className="text-mute">{r.l}</span>
                  <div className="relative h-5 rounded-full bg-surface2">
                    <div className="absolute left-1/2 top-0 h-full w-px bg-mute/50" />
                    <motion.div initial={{ width: 0 }} whileInView={{ width: `${Math.abs(r.v) * 160}%` }} viewport={{ once: true }} transition={{ delay: 0.15 * i, duration: 0.8 }}
                      className={cn("absolute top-0 h-full max-w-[50%] rounded-full", r.v >= 0 ? "left-1/2 bg-good" : "right-1/2 bg-bad")} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs text-mute">Green bars push the customer towards &quot;subscribe&quot;, red bars push away. The real values for your customers appear in the app.</p>
          </div>
        </Reveal>
        <Reveal className="order-1 lg:order-2" delay={0.1}>
          <span className="chip">Explainability</span>
          <h2 className="section-title mt-4">Not just a number. A reason.</h2>
          <p className="mt-4 text-mute">Every score is broken down with SHAP values, a method from game theory that shares the prediction out fairly between the inputs. Your team sees which facts helped and which hurt, so they can trust the score, challenge it, and talk to the customer with the right context.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {["A typed plain-language summary for each customer", "Top drivers across your whole file", "Global feature ranking on the Model page"].map((t) => (<li key={t} className="flex gap-3"><CheckCircle2 className="mt-0.5 shrink-0 text-brand" size={18} />{t}</li>))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ TRUST */
export function Trust() {
  const t = [
    { icon: ShieldCheck, h: "No data leakage", d: "The call duration is excluded because it is only known after the call. All preprocessing happens inside a pipeline fitted on training data only." },
    { icon: Scale, h: "Fairness audited", d: "We compared results by age band and marital status, and checked what happens when those fields are removed." },
    { icon: Lock, h: "Your data stays yours", d: "Each account only sees its own rows, enforced by database row-level security. Nothing is sold or shared." },
    { icon: LineChart, h: "Honest metrics", d: "Scores are judged on a held-out test set with confidence intervals, not on data the model has already seen." },
  ];
  return (
    <section id="trust" className="scroll-mt-20 bg-surface2/60 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <Reveal className="mx-auto max-w-2xl text-center"><span className="chip">Trust &amp; responsible use</span><h2 className="section-title mt-4">Built to be questioned</h2>
          <p className="mt-4 text-mute">BankPulse is a ranking aid. It helps decide who to call first. It must never be used to deny a customer a service or an offer.</p></Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2">
          {t.map((x, i) => (
            <Reveal key={x.h} delay={i * 0.08}>
              <div className="card card-hover flex h-full gap-4 p-6">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand2/10 text-brand2"><x.icon size={22} /></div>
                <div><h3 className="font-semibold">{x.h}</h3><p className="mt-1.5 text-sm leading-relaxed text-mute">{x.d}</p></div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ FAQ */
export function Faq() {
  const q = [
    ["What file do I upload?", "A CSV with these 15 columns: age, job, marital, education, default, balance, housing, loan, contact, day, month, campaign, pdays, previous, poutcome. A customer_id column is optional. Up to 5,000 rows and 4 MB. A sample file is available inside the app."],
    ["Why is call duration not used?", "Because you only know how long a call lasted after it happened. Using it would make the model look brilliant in testing and be useless in real life. This is called data leakage, and we deliberately avoid it."],
    ["How accurate is it?", "On held-out customers the model reaches a ROC-AUC of about 0.81. That means it ranks a random subscriber above a random non-subscriber about 81% of the time. It is a strong ranking aid, not a crystal ball."],
    ["Is my data safe?", "Results are stored in your own account and protected by row-level security. Sign-in uses a one-time code sent to your email, so there are no passwords to leak."],
    ["Can I use it to refuse customers?", "No. Use the score only to prioritise outreach. Age and marital status are sensitive attributes and the fairness section of the Model page explains the limits."],
  ];
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-24 sm:px-6">
      <Reveal className="text-center"><span className="chip">FAQ</span><h2 className="section-title mt-4">Questions, answered</h2></Reveal>
      <div className="mt-10 space-y-3">
        {q.map(([a, b], i) => (
          <Reveal key={a} delay={i * 0.05}>
            <div className="card overflow-hidden">
              <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold" aria-expanded={open === i}>
                {a}<ChevronDown size={18} className={cn("shrink-0 text-mute transition-transform", open === i && "rotate-180")} />
              </button>
              <motion.div initial={false} animate={{ height: open === i ? "auto" : 0, opacity: open === i ? 1 : 0 }} className="overflow-hidden">
                <p className="px-5 pb-5 text-sm leading-relaxed text-mute">{b}</p>
              </motion.div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ CTA */
export function Cta() {
  return (
    <section className="px-4 pb-24 sm:px-6">
      <Reveal>
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-600 p-10 text-center text-white shadow-glow sm:p-16">
          <div className="bg-grid absolute inset-0 opacity-30" />
          <div className="relative">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Ready to find your next yes?</h2>
            <p className="mx-auto mt-3 max-w-xl text-white/85">Create a free account with just your email, upload a CSV and see your ranked call list in seconds.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/login?mode=signup" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold text-emerald-700 transition hover:scale-105 active:scale-95">Create free account <MousePointerClick size={18} /></Link>
              <Link href="/login" className="inline-flex items-center gap-2 rounded-xl border border-white/40 px-6 py-3 font-semibold transition hover:bg-white/10">Log in</Link>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
