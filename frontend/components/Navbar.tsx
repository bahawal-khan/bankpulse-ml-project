"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X, ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { useAuth } from "./AuthProvider";

const LINKS = [
  { href: "#problem", label: "Problem" }, { href: "#solution", label: "Solution" }, { href: "#how", label: "How it works" },
  { href: "#features", label: "Features" }, { href: "#trust", label: "Trust" }, { href: "#faq", label: "FAQ" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user } = useAuth();
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 12);
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-all ${scrolled ? "glass border-b border-line shadow-card" : ""}`}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <ul className="hidden items-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}><a href={l.href} className="rounded-lg px-3 py-2 text-sm font-medium text-mute transition hover:bg-surface2 hover:text-ink">{l.label}</a></li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Link href="/dashboard" className="btn-primary hidden sm:inline-flex">Open dashboard <ArrowRight size={16} /></Link>
          ) : (
            <>
              <Link href="/login" className="btn-ghost hidden sm:inline-flex">Log in</Link>
              <Link href="/login?mode=signup" className="btn-primary hidden sm:inline-flex">Get started <ArrowRight size={16} /></Link>
            </>
          )}
          <button aria-label="Menu" onClick={() => setOpen((o) => !o)} className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface lg:hidden">{open ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="glass border-b border-line lg:hidden">
            <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3">
              {LINKS.map((l) => <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-surface2">{l.label}</a>)}
              <div className="mt-2 grid grid-cols-2 gap-2">
                {user ? <Link href="/dashboard" className="btn-primary col-span-2">Open dashboard</Link> : (<>
                  <Link href="/login" className="btn-ghost">Log in</Link><Link href="/login?mode=signup" className="btn-primary">Get started</Link></>)}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
