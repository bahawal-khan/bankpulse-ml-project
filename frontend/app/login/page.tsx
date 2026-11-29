"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, KeyRound, Loader2, Mail, ShieldCheck, Sparkles, Building2, User as UserIcon } from "lucide-react";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import Typewriter from "@/components/Typewriter";
import { Notice } from "@/components/ui";
import { useAuth } from "@/components/AuthProvider";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { cn } from "@/lib/utils";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">(params.get("mode") === "signup" ? "signup" : "login");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [cool, setCool] = useState(0);
  const [usePw, setUsePw] = useState(true);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [flow, setFlow] = useState<"login" | "signup">("login");

  useEffect(() => { if (!loading && user) router.replace("/dashboard"); }, [user, loading, router]);
  useEffect(() => {
    // Supabase puts a failure reason in the URL when a link fails. Show a short, plain-text version.
    const m = (window.location.hash + window.location.search).match(/error_description=([^&]+)/);
    if (m) {
      try { setErr(decodeURIComponent(m[1].replace(/\+/g, " ")).slice(0, 140) + ". Please request a new code."); } catch { /* ignore bad encoding */ }
    }
  }, []);
  useEffect(() => { if (cool <= 0) return; const t = setTimeout(() => setCool(cool - 1), 1000); return () => clearTimeout(t); }, [cool]);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault(); setErr(""); setInfo("");
    if (flow === "signup") { await resendSignup(); return; }
    setFlow("login");
    setBusy(true);
    const { error } = await supabase().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
    setBusy(false);
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("signups not allowed") || m.includes("not found")) {
        // Do not reveal whether an account exists (prevents probing for registered emails): behave as if the code was sent.
        setStep("code"); setCool(45);
        setInfo(`If ${email.trim()} has an account, a 6-digit code is on its way. No email after a few minutes? Check the address or use “Create account”.`);
        return;
      }
      if (m.includes("rate") || error.status === 429) setErr("Too many requests. Please wait a minute and try again.");
      else setErr("Could not send the code. Please try again.");
      return;
    }
    setStep("code"); setCool(45); setInfo(`We sent a 6-digit code to ${email.trim()}. Enter it below. It can take a minute to arrive. Check spam too.`);
  }

  async function resendSignup() {
    setBusy(true);
    const { error } = await supabase().auth.resend({ type: "signup", email: email.trim() });
    setBusy(false);
    if (error) { setErr((error.message.toLowerCase().includes("rate") || error.status === 429) ? "Too many requests. Please wait a minute and try again." : "Could not send the code. Please try again."); return; }
    setCool(45); setInfo(`We sent a new 6-digit code to ${email.trim()}. Check spam too.`);
  }

  async function signUp(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setInfo("");
    if (!name.trim()) { setErr("Please enter your name."); return; }
    if (pw.length < 8) { setErr("Choose a password of at least 8 characters."); return; }
    if (pw.length > 72) { setErr("Password is too long (maximum 72 characters)."); return; }
    if (pw !== pw2) { setErr("The two passwords do not match."); return; }
    setBusy(true);
    const { data, error } = await supabase().auth.signUp({
      email: email.trim(), password: pw,
      options: { data: { full_name: name.trim(), company_name: company.trim() } },
    });
    setBusy(false);
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("rate") || error.status === 429) setErr("Too many requests. Please wait a minute and try again.");
      else if (m.includes("password")) setErr("That password is too weak. Use at least 8 characters with letters and numbers.");
      else setErr("Could not create the account. Please check the details and try again.");
      return;
    }
    if (data.session) { router.replace("/dashboard"); return; }
    // Same message whether or not the email is already registered (no account probing).
    setFlow("signup"); setStep("code"); setCool(45);
    setInfo(`If ${email.trim()} is new, a 6-digit code is on its way to confirm it. Already have an account? Go back and log in.`);
  }

  async function signInPw(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) { setErr("Wrong email or password."); return; }
    router.replace("/dashboard");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    setBusy(true);
    const { error } = await supabase().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: flow === "signup" ? "signup" : "email" });
    setBusy(false);
    if (error) { setErr("That code is wrong or has expired. Request a new one."); return; }
    router.replace("/dashboard");
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* brand panel */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-emerald-600 via-teal-700 to-indigo-700 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="bg-grid absolute inset-0 opacity-25" />
        <div className="absolute -right-20 -top-20 h-80 w-80 animate-float rounded-full bg-white/10 blur-3xl" />
        <Link href="/" className="relative flex items-center gap-2 text-lg font-bold"><Sparkles size={20} /> BankPulse</Link>
        <div className="relative">
          <h2 className="text-4xl font-extrabold leading-tight">
            <Typewriter phrases={["Rank customers. Call smarter.", "Understand every score.", "Turn a CSV into a call list."]} pause={2200} />
          </h2>
          <p className="mt-4 max-w-md text-white/80">Log in with your password, or with a one-time code sent to your email.</p>
          <ul className="mt-8 space-y-3 text-sm">
            {["Private workspace with row-level security", "Explainable predictions, powered by SHAP", "Reports in PDF and Word"].map((t) => <li key={t} className="flex items-center gap-2"><ShieldCheck size={16} />{t}</li>)}
          </ul>
        </div>
        <p className="relative text-xs text-white/60">CS-13410 Machine Learning project</p>
      </div>

      {/* form */}
      <div className="relative flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between"><div className="lg:invisible"><Logo /></div><ThemeToggle /></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {!supabaseConfigured && <div className="mb-6"><Notice tone="bad">Supabase is not configured. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code> (or Vercel environment variables) and restart.</Notice></div>}
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.25 }}>
              {step === "email" ? (
                <>
                  <h1 className="text-3xl font-bold tracking-tight">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
                  <p className="mt-2 text-sm text-mute">{mode === "login" ? "Log in with your email and password." : "Tell us who you are and choose a password. We will confirm your email with a one-time code."}</p>
                  <div className="mt-6 grid grid-cols-2 rounded-xl border border-line bg-surface2 p-1 text-sm font-semibold">
                    {(["login", "signup"] as const).map((m) => (
                      <button key={m} type="button" onClick={() => { setMode(m); setErr(""); setPw(""); setPw2(""); }} className={cn("rounded-lg py-2 transition", mode === m ? "bg-surface shadow text-ink" : "text-mute hover:text-ink")}>{m === "login" ? "Log in" : "Create account"}</button>
                    ))}
                  </div>
                  <form onSubmit={mode === "signup" ? signUp : usePw ? signInPw : sendCode} className="mt-6 space-y-4">
                    {mode === "signup" && (
                      <>
                        <div><label className="label" htmlFor="name">Full name</label>
                          <div className="relative"><UserIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" /><input id="name" className="input pl-10" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" /></div></div>
                        <div><label className="label" htmlFor="company">Company <span className="font-normal normal-case">(optional)</span></label>
                          <div className="relative"><Building2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" /><input id="company" className="input pl-10" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Your bank or team" autoComplete="organization" /></div></div>
                      </>
                    )}
                    <div><label className="label" htmlFor="email">Email</label>
                      <div className="relative"><Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" /><input id="email" type="email" required className="input pl-10" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div></div>
                    {(mode === "signup" || usePw) && (
                      <div><label className="label" htmlFor="pw">Password</label>
                        <div className="relative"><KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" /><input id="pw" type="password" required maxLength={72} className="input pl-10" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></div></div>
                    )}
                    {mode === "signup" && (
                      <div><label className="label" htmlFor="pw2">Confirm password</label>
                        <div className="relative"><KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" /><input id="pw2" type="password" required maxLength={72} className="input pl-10" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Type it again" autoComplete="new-password" /></div></div>
                    )}
                    {err && <Notice tone="bad">{err}</Notice>}
                    <button className="btn-primary w-full py-3" disabled={busy || !supabaseConfigured || !email || ((usePw || mode === "signup") && !pw) || (mode === "signup" && !pw2)}>{busy ? <Loader2 className="animate-spin" size={18} /> : mode === "signup" ? <>Create account <ArrowRight size={16} /></> : usePw ? <>Log in <ArrowRight size={16} /></> : <>Send code <ArrowRight size={16} /></>}</button>
                    {mode === "login" && <button type="button" onClick={() => { setUsePw(!usePw); setErr(""); setPw(""); }} className="w-full text-center text-sm text-mute hover:text-ink">{usePw ? "Email me a sign-in code instead" : "Log in with a password instead"}</button>}
                  </form>
                </>
              ) : (
                <>
                  <button onClick={() => { setStep("email"); setCode(""); setErr(""); setFlow("login"); if (flow === "signup") setMode("login"); }} className="mb-4 inline-flex items-center gap-1 text-sm text-mute hover:text-ink"><ArrowLeft size={15} /> Change email</button>
                  <h1 className="text-3xl font-bold tracking-tight">Check your email</h1>
                  <p className="mt-2 text-sm text-mute">{info}</p>
                  <form onSubmit={verify} className="mt-6 space-y-4">
                    <div><label className="label" htmlFor="code">Verification code</label>
                      <div className="relative"><KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />
                        <input id="code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={10} className="input pl-10 text-center font-mono text-xl tracking-[0.35em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••" /></div></div>
                    {err && <Notice tone="bad">{err}</Notice>}
                    <button className="btn-primary w-full py-3" disabled={busy || code.length < 6}>{busy ? <Loader2 className="animate-spin" size={18} /> : "Verify and continue"}</button>
                    <button type="button" disabled={cool > 0 || busy} onClick={() => sendCode()} className="w-full text-center text-sm text-mute hover:text-ink disabled:opacity-60">{cool > 0 ? `Resend code in ${cool}s` : "Resend code"}</button>
                  </form>
                </>
              )}
            </motion.div>
          </AnimatePresence>
          <p className="mt-8 text-center text-xs text-mute">By continuing you agree to use BankPulse for ranking outreach only, never to refuse a service.</p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense fallback={null}><LoginInner /></Suspense>;
}
