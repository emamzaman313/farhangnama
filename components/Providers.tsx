"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import type { MemberProfile } from "@/lib/types";

type SessionContextValue = {
  user: User | null;
  profile: MemberProfile | null;
  role: "admin" | "member" | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [role, setRole] = useState<"admin" | "member" | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMember = useCallback(async (memberId: string | null) => {
    if (!supabase || !memberId) {
      setProfile(null);
      setRole(null);
      return;
    }

    const [profileResult, roleResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .eq("id", memberId)
        .maybeSingle(),
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", memberId)
        .maybeSingle(),
    ]);

    setProfile(profileResult.data as MemberProfile | null);
    setRole((roleResult.data?.role as "admin" | "member" | undefined) ?? null);
  }, []);

  useEffect(() => {
    if (!supabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setUser(data.session?.user ?? null);
      void loadMember(data.session?.user.id ?? null).finally(() => {
        if (alive) setLoading(false);
      });
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      window.setTimeout(() => {
        void loadMember(session?.user.id ?? null).finally(() => {
          if (alive) setLoading(false);
        });
      }, 0);
    });

    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [loadMember]);

  const refreshProfile = useCallback(async () => {
    await loadMember(user?.id ?? null);
  }, [loadMember, user?.id]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  const value = useMemo(
    () => ({ user, profile, role, loading, refreshProfile, signOut }),
    [user, profile, role, loading, refreshProfile, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside Providers");
  return context;
}
