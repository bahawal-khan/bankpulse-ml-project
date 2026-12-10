"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Bot, Loader2, RotateCcw, SendHorizonal, ShieldCheck, Sparkles, X } from "lucide-react";
import { streamChat } from "@/lib/api";
import type { ChatSource } from "@/lib/types";
import { cn } from "@/lib/utils";

type Msg = { id: number; role: "user" | "bot"; text: string; tone?: "ok" | "info" | "warn" | "error"; sources?: ChatSource[]; streaming?: boolean };

const STARTERS = ["What is BankPulse?", "How do I upload a CSV?", "Which model is the best?", "Is my data safe?", "Why is call duration not used?"];
const MAX_CHARS = 500;
const WELCOME: Msg = { id: 0, role: "bot", tone: "info", text: "Hi! I'm the BankPulse assistant. I answer only from the project's documentation, so I won't make things up. What would you like to know?" };

/** Only http(s) links are made clickable; everything else stays plain text (React escapes it). */
function linkify(text: string): ReactNode[] {
  return text.split(/(https?:\/\/[^\s)]+[^\s).,;])/g).map((part, i) =>
    /^https?:\/\//.test(part)
      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-brand underline underline-offset-2">{part}</a>
      : <span key={i}>{part}</span>);
}

/** The launcher: a gradient ring that keeps rotating around the bot, with a small dot orbiting it. */
function Launcher({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={open ? "Close the BankPulse assistant" : "Open the BankPulse assistant"} aria-expanded={open} data-testid="chat-launcher"
      className="group relative grid h-[60px] w-[60px] place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand/70 focus-visible:ring-offset-2 focus-visible:ring-offset-bg">
      {/* rotating gradient ring */}
      <span aria-hidden data-testid="chat-ring" className={cn("absolute inset-0 rounded-full animate-spinSlow group-hover:animate-spinMed motion-reduce:animate-none", open && "!animate-none opacity-60")}
        style={{ background: "conic-gradient(from 0deg, rgb(var(--brand)), rgb(var(--brand2)), rgb(var(--brand) / 0) 62%, rgb(var(--brand)))", WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 3.5px), #000 calc(100% - 3px))", mask: "radial-gradient(farthest-side, transparent calc(100% - 3.5px), #000 calc(100% - 3px))" }} />
      {/* orbiting dot */}
      {!open && <span aria-hidden className="absolute inset-0 animate-spinMed motion-reduce:hidden"><span className="absolute -top-0.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-brand2 shadow-[0_0_10px_rgb(var(--brand2))]" /></span>}
      {/* soft pulse */}
      {!open && <span aria-hidden className="absolute inset-1 rounded-full bg-brand/30 animate-pulseRing motion-reduce:hidden" />}
      {/* core */}
      <span className="relative grid h-[46px] w-[46px] place-items-center rounded-full text-white shadow-glow transition-transform duration-300 group-hover:scale-105 group-active:scale-95"
        style={{ background: "linear-gradient(135deg, rgb(5 150 105), rgb(79 70 229))" }}>
        {open ? <X size={22} /> : <Bot size={24} className="animate-bob motion-reduce:animate-none" />}
      </span>
    </button>
  );
}

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([WELCOME]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [nudge, setNudge] = useState(false);
  const idRef = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherWrap = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // a gentle hint, once per browser session
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("bp_chat_nudge") === "1"; } catch { /* storage blocked */ }
    if (seen) return;
    const t1 = setTimeout(() => setNudge(true), 3500);
    const t2 = setTimeout(() => setNudge(false), 12000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  const dismissNudge = useCallback(() => { setNudge(false); try { sessionStorage.setItem("bp_chat_nudge", "1"); } catch { /* ignore */ } }, []);

  useEffect(() => { if (open) { dismissNudge(); setTimeout(() => inputRef.current?.focus(), 150); } }, [open, dismissNudge]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: busy ? "auto" : "smooth" }); }, [msgs, busy]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); launcherWrap.current?.querySelector("button")?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => () => abortRef.current?.abort(), []);   // leaving the page cancels any running answer

  const send = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q || busy) return;
    const history = msgs.filter((m) => m.role === "user").map((m) => m.text);
    setMsgs((m) => [...m, { id: idRef.current++, role: "user", text: q.slice(0, MAX_CHARS) }]);
    setText(""); setBusy(true);
    const botId = idRef.current++;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const r = await streamChat(q.slice(0, MAX_CHARS), history, (piece, status) => {
        // the first piece creates the bot bubble; the typing dots show until then
        setMsgs((m) => m.some((x) => x.id === botId)
          ? m.map((x) => (x.id === botId ? { ...x, text: x.text + piece } : x))
          : [...m, { id: botId, role: "bot", text: piece, tone: status === "answered" ? "ok" : status === "no_answer" ? "info" : "warn", streaming: true }]);
      }, ctrl.signal);
      const final: Msg = { id: botId, role: "bot", text: r.answer, sources: r.status === "answered" ? r.sources : [],
        tone: r.status === "answered" ? "ok" : r.status === "no_answer" ? "info" : "warn", streaming: false };
      setMsgs((m) => (m.some((x) => x.id === botId) ? m.map((x) => (x.id === botId ? final : x)) : [...m, final]));
    } catch (e) {
      if ((e as Error).name === "AbortError") return;           // reset / unmount: nothing to show
      const err: Msg = { id: botId, role: "bot", tone: "error", text: (e as Error).message || "Something went wrong. Please try again." };
      setMsgs((m) => (m.some((x) => x.id === botId) ? m.map((x) => (x.id === botId ? { ...err, text: x.text ? x.text + "\n\n" + err.text : err.text } : x)) : [...m, err]));
    } finally {
      if (abortRef.current === ctrl) { abortRef.current = null; setBusy(false); setTimeout(() => inputRef.current?.focus(), 50); }
    }
  }, [busy, msgs]);

  const onSubmit = (e: FormEvent) => { e.preventDefault(); void send(text); };
  const reset = () => { abortRef.current?.abort(); abortRef.current = null; setBusy(false); setMsgs([WELCOME]); setText(""); inputRef.current?.focus(); };
  const onlyWelcome = msgs.length === 1;

  return (
    <div className="no-print fixed bottom-4 right-4 z-[60] sm:bottom-6 sm:right-6" data-testid="chat-widget">
      <AnimatePresence>
        {open && (
          <motion.section key="panel" role="dialog" aria-label="BankPulse assistant" data-testid="chat-panel"
            initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.97 }} transition={{ duration: 0.2 }}
            className="fixed inset-x-3 bottom-[88px] flex max-h-[calc(100dvh-110px)] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-card sm:absolute sm:inset-x-auto sm:bottom-[76px] sm:right-0 sm:w-[400px] sm:max-h-[min(620px,calc(100dvh-120px))]"
            style={{ height: "min(620px, calc(100dvh - 110px))" }}>
            {/* header */}
            <header className="flex items-center gap-3 border-b border-line px-4 py-3" style={{ background: "linear-gradient(120deg, rgb(5 150 105 / .12), rgb(79 70 229 / .12))" }}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white" style={{ background: "linear-gradient(135deg, rgb(5 150 105), rgb(79 70 229))" }}><Bot size={22} /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">BankPulse Assistant</div>
                <div className="flex items-center gap-1 truncate text-[11px] text-mute"><BookOpen size={11} />Answers from the project docs only</div>
              </div>
              <button onClick={reset} aria-label="Start a new conversation" title="New conversation" className="grid h-8 w-8 place-items-center rounded-lg text-mute transition hover:bg-surface2 hover:text-ink"><RotateCcw size={15} /></button>
              <button onClick={() => setOpen(false)} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-mute transition hover:bg-surface2 hover:text-ink"><X size={17} /></button>
            </header>

            {/* messages */}
            <div ref={listRef} role="log" aria-live="polite" aria-busy={busy} aria-label="Conversation" className="flex-1 space-y-3 overflow-y-auto px-4 py-4" data-testid="chat-messages">
              {msgs.map((m) => (
                <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  <div data-role={m.role} data-tone={m.tone}
                    className={cn("max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed",
                      m.role === "user" ? "rounded-br-md text-white" : "rounded-bl-md border",
                      m.role === "bot" && m.tone === "warn" && "border-warn/40 bg-warn/10",
                      m.role === "bot" && m.tone === "error" && "border-bad/40 bg-bad/10",
                      m.role === "bot" && (m.tone === "ok" || m.tone === "info" || !m.tone) && "border-line bg-surface2")}
                    style={m.role === "user" ? { background: "linear-gradient(135deg, rgb(5 150 105), rgb(79 70 229))" } : undefined}>
                    {m.role === "bot" ? linkify(m.text) : m.text}
                    {m.streaming && <span aria-hidden data-testid="chat-caret" className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-brand align-baseline" />}
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2" data-testid="chat-sources">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-mute">Source</span>
                        {m.sources.map((s) => <span key={s.id} className="chip !px-2 !py-0.5 !text-[10.5px]" title={s.title}>{s.title}</span>)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {busy && !msgs.some((m) => m.streaming) && (
                <div className="flex justify-start" aria-label="The assistant is typing">
                  <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-line bg-surface2 px-4 py-3">
                    {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-mute" style={{ animationDelay: `${i * 0.15}s` }} />)}
                  </div>
                </div>
              )}
              {onlyWelcome && !busy && (
                <div className="flex flex-wrap gap-2 pt-1" data-testid="chat-starters">
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => void send(s)} className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/5 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/15">
                      <Sparkles size={12} />{s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* input */}
            <form onSubmit={onSubmit} className="border-t border-line bg-surface p-3">
              <div className="flex items-center gap-2">
                <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))} maxLength={MAX_CHARS} placeholder="Ask about BankPulse…" aria-label="Your question"
                  enterKeyHint="send" autoComplete="off" disabled={busy} className="input !rounded-2xl !py-2.5" data-testid="chat-input" />
                <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="btn-primary !h-10 !w-10 shrink-0 !rounded-2xl !p-0" data-testid="chat-send">
                  {busy ? <Loader2 size={17} className="animate-spin" /> : <SendHorizonal size={17} />}
                </button>
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-snug text-mute"><ShieldCheck size={12} className="mt-px shrink-0 text-brand" />
                Please don&apos;t share personal data. Answers come only from the BankPulse knowledge document; if it isn&apos;t there, I&apos;ll say so.</p>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* nudge bubble */}
      <AnimatePresence>
        {nudge && !open && (
          <motion.div key="nudge" initial={{ opacity: 0, y: 8, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }}
            className="absolute bottom-[10px] right-[72px] flex w-max max-w-[220px] items-center gap-2 rounded-2xl rounded-br-md border border-line bg-surface px-3 py-2 text-xs font-medium shadow-card" data-testid="chat-nudge">
            <button onClick={() => { dismissNudge(); setOpen(true); }} className="text-left">Questions about BankPulse? <span className="text-brand">Ask me</span></button>
            <button onClick={dismissNudge} aria-label="Dismiss" className="text-mute hover:text-ink"><X size={13} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      <div ref={launcherWrap} className="flex justify-end"><Launcher open={open} onClick={() => setOpen((o) => !o)} /></div>
    </div>
  );
}
