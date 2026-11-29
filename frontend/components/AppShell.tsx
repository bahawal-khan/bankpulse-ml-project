"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Brain, History, LayoutDashboard, Loader2, LogOut, Sparkles } from "lucide-react";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { useAuth } from "./AuthProvider";
import { Notice } from "./ui";
import { supabaseConfigured } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/predict", label: "Predict", icon: Sparkles },
  { href: "/history", label: "History", icon: History },
  { href: "/model", label: "Model", icon: Brain },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (loading || user) return;
    const fromLink = typeof window !== "undefined" && /access_token|code=/.test(window.location.hash + window.location.search);
    const t = setTimeout(() => router.replace("/login"), fromLink ? 3000 : 0);
    return () => clearTimeout(t);
  }, [user, loading, router]);

  if (!supabaseConfigured) return <div className="grid min-h-screen place-items-center p-6"><div className="max-w-lg"><Notice tone="bad">Supabase is not configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.</Notice></div></div>;
  if (loading || !user) return <div className="grid min-h-screen place-items-center"><Loader2 className="animate-spin text-brand" size={32} /></div>;

  const name = (user.user_metadata?.full_name as string) || user.email?.split("@")[0] || "there";
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      {/* desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen flex-col border-r border-line bg-surface p-5 lg:flex">
        <Logo href="/dashboard" />
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {NAV.map((n) => {
            const active = path === n.href || path.startsWith(n.href + "/");
            return (
              <Link key={n.href} href={n.href} className={cn("flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition", active ? "bg-brand/10 text-brand" : "text-mute hover:bg-surface2 hover:text-ink")}>
                <n.icon size={18} />{n.label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand" />}
              </Link>
            );
          })}
        </nav>
        <div className="rounded-2xl border border-line bg-surface2 p-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-600 to-indigo-600 font-bold text-white">{name[0]?.toUpperCase()}</div>
            <div className="min-w-0"><div className="truncate text-sm font-semibold">{name}</div><div className="truncate text-xs text-mute">{user.email}</div></div>
          </div>
          <div className="mt-3 flex gap-2"><ThemeToggle className="!h-9 !w-9" /><button onClick={signOut} className="btn-ghost flex-1 !py-1.5 text-xs"><LogOut size={14} />Sign out</button></div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* mobile top bar */}
        <header className="no-print glass sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line px-4 lg:hidden">
          <Logo href="/dashboard" />
          <div className="flex items-center gap-2"><ThemeToggle className="!h-9 !w-9" /><button aria-label="Sign out" onClick={signOut} className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-surface"><LogOut size={16} /></button></div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>
        {/* mobile bottom nav */}
        <nav className="no-print glass fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden">
          {NAV.map((n) => {
            const active = path === n.href || path.startsWith(n.href + "/");
            return <Link key={n.href} href={n.href} className={cn("flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium", active ? "text-brand" : "text-mute")}><n.icon size={20} />{n.label}</Link>;
          })}
        </nav>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>{subtitle && <p className="mt-1 text-sm text-mute">{subtitle}</p>}</div>
      {action}
    </div>
  );
}
