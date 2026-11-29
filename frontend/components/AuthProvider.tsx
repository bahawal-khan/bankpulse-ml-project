"use client";
import type { Session, User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, supabaseConfigured } from "@/lib/supabase";

interface Ctx { user: User | null; session: Session | null; loading: boolean; signOut: () => Promise<void> }
const AuthCtx = createContext<Ctx>({ user: null, session: null, loading: true, signOut: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabaseConfigured) { setLoading(false); return; }
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => { if (supabaseConfigured) await supabase().auth.signOut(); setSession(null); };
  return <AuthCtx.Provider value={{ user: session?.user ?? null, session, loading, signOut }}>{children}</AuthCtx.Provider>;
}
