"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, BadgeCheck, Banknote, Check, Clock3, Flower2, Heart, LogOut, MessageCircle, Save, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";
import type { SupportRequest } from "@/lib/types";

type MemberComment = { id: string; content: string; visible: boolean; created_at: string; posts?: { title: string } | null };

const amounts = new Intl.NumberFormat("fa-IR");

export default function ProfilePage() {
  const router = useRouter();
  const { user, profile, role, loading, refreshProfile, signOut } = useSession();
  const [displayName, setDisplayName] = useState("");
  const [supports, setSupports] = useState<SupportRequest[]>([]);
  const [comments, setComments] = useState<MemberComment[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { setDisplayName(profile?.display_name || ""); }, [profile?.display_name]);

  useEffect(() => {
    if (!supabase || !user) return;
    void Promise.all([
      supabase.from("support_requests").select("id, amount_toman, payment_status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
      supabase.from("comments").select("id, content, visible, created_at, posts(title)").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
    ]).then(([supportResult, commentResult]) => {
      if (supportResult.data) setSupports(supportResult.data as SupportRequest[]);
      if (commentResult.data) setComments(commentResult.data as unknown as MemberComment[]);
    });
  }, [user]);

  if (loading) return <main className="profile-loading"><span className="spinner" /><span>حساب تو را پیدا می‌کنیم…</span></main>;
  if (!user) {
    return <main className="profile-gate"><div className="auth-card"><span className="auth-icon"><UserRound size={22} /></span><h1>پروفایل همراهان</h1><p>برای دیدن پیگیری‌هایت وارد حساب شو.</p><Link className="button button-primary full-button" href="/login">ورود یا عضویت <ArrowLeft size={16} /></Link><Link className="back-home-link" href="/">بازگشت به صفحهٔ اصلی</Link></div></main>;
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.from("profiles").update({ display_name: displayName.trim() }).eq("id", user.id);
    setBusy(false);
    if (updateError) setError("تغییر نام ذخیره نشد.");
    else {
      await refreshProfile();
      setNotice("نام نمایشی پروفایل به‌روز شد.");
    }
  };

  return (
    <main className="profile-page">
      <header className="profile-topbar">
        <Link className="brand-lockup" href="/"><span className="brand-mark"><Flower2 size={22} /></span><span className="brand-copy"><strong>فرهنگ‌نما</strong><small>روایتِ کارهای خوب</small></span></Link>
        <div className="profile-top-links">{role === "admin" && <Link href="/admin"><ShieldCheck size={15} /> اتاق فرمان <ArrowUpRight size={14} /></Link>}<Link href="/"><ArrowLeft size={15} /> برگشت به روایت‌ها</Link></div>
      </header>
      <div className="profile-layout">
        <aside className="profile-identity-card">
          <span className="profile-avatar-large">{profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : <UserRound size={31} />}</span>
          <span className="eyebrow">حساب همراه</span>
          <h1>{profile?.display_name || "همراه فرهنگ"}</h1>
          <p dir="ltr">{user.email}</p>
          <span className={"member-role-pill" + (role === "admin" ? " is-admin" : "")}>{role === "admin" ? <ShieldCheck size={14} /> : <Flower2 size={14} />}{role === "admin" ? "مدیر فرهنگ‌نما" : "عضو جامعهٔ فرهنگ‌نما"}</span>
          <div className="identity-divider" />
          <div className="identity-stat-row"><span><MessageCircle size={15} /> نظرها</span><b>{amounts.format(comments.length)}</b></div>
          <div className="identity-stat-row"><span><Heart size={15} /> همراهی‌ها</span><b>{amounts.format(supports.length)}</b></div>
          <button className="signout-link" type="button" onClick={async () => { await signOut(); router.push("/"); }}><LogOut size={16} /> خروج از حساب</button>
        </aside>

        <div className="profile-main">
          <div className="profile-heading"><span className="eyebrow"><span className="eyebrow-line" /> فضای شخصی تو</span><h2>همراهی‌ات را دنبال کن</h2><p>نامت را ویرایش کن و وضعیت نظرها و حمایت‌هایت را ببین.</p></div>
          {notice && <div className="notice notice-success"><Check size={15} />{notice}</div>}
          {error && <div className="notice notice-error">{error}</div>}
          <form className="profile-edit-card profile-surface" onSubmit={(event) => void saveProfile(event)}>
            <div className="profile-surface-heading"><div><span className="settings-heading-icon green"><UserRound size={17} /></span><div><b>اطلاعات نمایشی</b><small>ایمیل در روایت‌ها نشان داده نمی‌شود.</small></div></div><BadgeCheck size={18} className="profile-verified" /></div>
            <label className="field"><span>نامی که کنار نظرت دیده می‌شود</span><input className="plain-input" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={60} required /></label>
            <div className="profile-email-row"><span>ایمیل حساب</span><b dir="ltr">{user.email}</b><span className="email-lock"><ShieldCheck size={14} /> خصوصی</span></div>
            <button className="button button-primary" type="submit" disabled={busy}><Save size={15} />{busy ? "در حال ذخیره…" : "ذخیرهٔ تغییرات"} <ArrowLeft size={15} /></button>
          </form>

          <section className="profile-surface profile-history">
            <div className="profile-surface-heading"><div><span className="settings-heading-icon amber"><Banknote size={17} /></span><div><b>حمایت‌های من</b><small>پرداخت‌ها تا تطبیق مدیر قطعی نیستند.</small></div></div><span className="history-count">{amounts.format(supports.length)}</span></div>
            {supports.length ? supports.map((item) => (
              <div className="profile-history-row" key={item.id}><span className={"history-icon " + item.payment_status}><Banknote size={16} /></span><div><b>{amounts.format(item.amount_toman)} تومان</b><small>{new Date(item.created_at).toLocaleDateString("fa-IR")}</small></div><span className={"status-pill " + item.payment_status}>{statusLabel(item.payment_status)}</span></div>
            )) : <div className="profile-empty-history"><Heart size={20} /><p>هنوز حمایتی ثبت نکرده‌ای.</p><Link href="/#feed">دیدن روایت‌ها و همراهی <ArrowLeft size={14} /></Link></div>}
          </section>

          <section className="profile-surface profile-history">
            <div className="profile-surface-heading"><div><span className="settings-heading-icon lilac"><MessageCircle size={17} /></span><div><b>نظرهای من</b><small>نظرهای تازه بعد از بررسی مدیر منتشر می‌شوند.</small></div></div><span className="history-count">{amounts.format(comments.length)}</span></div>
            {comments.length ? comments.map((item) => (
              <div className="profile-comment-row" key={item.id}><span className={"comment-state " + (item.visible ? "visible" : "pending")}>{item.visible ? <Check size={14} /> : <Clock3 size={14} />}</span><div><p>{item.content}</p><small>در «{item.posts?.title || "روایت"}» · {item.visible ? "منتشرشده" : "در صف بررسی"}</small></div><span className="profile-comment-date">{new Date(item.created_at).toLocaleDateString("fa-IR")}</span></div>
            )) : <div className="profile-empty-history"><MessageCircle size={20} /><p>هنوز نظری ثبت نکرده‌ای.</p><Link href="/#feed">رفتن به فید روایت‌ها <ArrowLeft size={14} /></Link></div>}
          </section>
        </div>
      </div>
    </main>
  );
}

function statusLabel(status: SupportRequest["payment_status"]) {
  if (status === "confirmed") return "تأیید شد";
  if (status === "under_review") return "در حال بررسی";
  if (status === "rejected") return "رد شد";
  return "در انتظار انتقال";
}
