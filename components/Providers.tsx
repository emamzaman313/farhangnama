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
import { AlertTriangle, Bell, ShieldAlert } from "lucide-react";
import { StartupSplash } from "@/components/OrbitalLoader";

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

  return <SessionContext.Provider value={value}>{children}<StartupSplash ready={!loading} /><MemberExperience /></SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside Providers");
  return context;
}

type MemberNotice = {
  id: string;
  source: "admin" | "question_answer";
  action_type?: "warning" | "announcement";
  title: string;
  body: string;
  href?: string | null;
};
function MemberExperience() {
  const { user } = useSession();
  const [notices, setNotices] = useState<MemberNotice[]>([]);
  const [noticeError, setNoticeError] = useState("");
  const current = notices[0];
  useEffect(() => {
    if (!user || !supabase) { setNotices([]); return; }
    let active = true;
    void Promise.all([
      supabase.functions.invoke("admin-users", { body: { action: "pending" } }),
      supabase.from("notifications").select("id,notification_type,title,body,href").eq("notification_type", "question_answer").is("read_at", null).order("created_at", { ascending: true }).limit(20),
    ]).then(([actionResult, notificationResult]) => {
      if (!active) return;
      const adminNotices = (Array.isArray(actionResult.data?.notices) ? actionResult.data.notices : []).map((notice: Omit<MemberNotice, "source">) => ({ ...notice, source: "admin" as const }));
      const answerNotices = (notificationResult.data || []).map((notice) => ({ ...notice, source: "question_answer" as const }));
      setNotices([...adminNotices, ...answerNotices]);
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!user || !supabase) return;
    let lastInput = Date.now();
    const markActive = () => { lastInput = Date.now(); };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((name) => window.addEventListener(name, markActive, { passive: true }));
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastInput < 120000) {
        void supabase?.functions.invoke("admin-users", { body: { action: "heartbeat" } });
      }
    }, 60000);
    return () => { window.clearInterval(timer); events.forEach((name) => window.removeEventListener(name, markActive)); };
  }, [user?.id]);

  const openNoticeLink = async () => {
    if (!current?.href || !current.href.startsWith("/")) return;
    if (await acknowledge()) window.location.assign(current.href);
  };
  const acknowledge = async () => {
    if (!current || !supabase) return false;
    setNoticeError("");
    const result = current.source === "admin"
      ? await supabase.functions.invoke("admin-users", { body: { action: "acknowledge", noticeId: current.id } })
      : await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", current.id).is("read_at", null);
    const error = result.error;
    if (!error) { setNotices((items) => items.slice(1)); return true; }
    setNoticeError("اعلان هنوز ثبت‌نشده مانده است؛ دوباره تلاش کن.");
    return false;
  };
  if (!current) return null;
  const warning = current.action_type === "warning";
  const answerHref = current.source === "question_answer" && /^\/dialogue\/answers\/[0-9a-f-]{36}$/i.test(current.href || "") ? current.href : null;
  const openAnswer = async () => {
    if (!answerHref) return;
    if (await acknowledge()) window.location.assign(answerHref);
  };
  return <div className={"member-notice-backdrop " + (warning ? "is-warning" : "is-announcement")} role={warning ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby="member-notice-title" aria-describedby="member-notice-body">
    <section className="member-notice-card">
      {warning && <div className="member-warning-mark" aria-hidden="true"><span>!</span><AlertTriangle/><ShieldAlert/><AlertTriangle/></div>}
      <span className="member-notice-kicker">{warning ? <><ShieldAlert size={18}/> اخطار رسمی مدیریت</> : current.source === "question_answer" ? <><Bell size={18}/> پاسخ پرسش شما</> : <><Bell size={18}/> پیام خصوصی فرهنگ‌نما</>}</span>
      <h2 id="member-notice-title">{current.title || (warning ? "اخطار مدیریتی" : "اعلامیهٔ خصوصی")}</h2>
      <p id="member-notice-body">{current.body}</p>
      {warning && <div className="member-warning-stamp">نیازمند توجه</div>}
      {noticeError && <p className="dialogue-error" role="alert">{noticeError}</p>}
      {current.source === "question_answer" ? <div className="member-notice-actions"><button className="button button-primary" type="button" disabled={!answerHref} onClick={() => void openAnswer()}>دیدن پاسخ کامل و منابع</button><button className="button button-outline" type="button" onClick={() => setNotices((items) => items.slice(1))}>بعداً</button></div> : current.href?.startsWith("/") ? <div className="member-notice-actions"><button className="button button-primary" type="button" onClick={() => void openNoticeLink()}>ورود به پنل مدیریت محدود</button><button className="button button-outline" type="button" onClick={() => void acknowledge()}>متوجه شدم</button></div> : <button className="button button-primary" type="button" onClick={() => void acknowledge()}><AlertTriangle size={16}/> متوجه شدم</button>}
    </section>
  </div>;
}
