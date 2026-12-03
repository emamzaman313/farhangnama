"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, BadgeCheck, Banknote, Camera, Check, Clock3, Flower2, Heart, LogOut, MessageCircle, Save, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";
import { uploadMediaFile } from "@/lib/upload";
import { BrandMark } from "@/components/BrandMark";
import { CompactNavigation } from "@/components/CompactNavigation";
import type { SupportRequest } from "@/lib/types";

type MemberComment = { id: string; content: string; visible: boolean; created_at: string; posts?: { title: string } | null };
type RoleBadge = { role_code: string; role?: { name: string; symbol: string; badge_label: string } | null };
type RoleAppointment = { assignment_id: string; role_code: string; role_name: string; symbol: string; badge_label: string; duties: string; limitations: string; appointment_message: string; permission_list: string; status: string; scope_type: string; scope_id: string | null; reason: string; starts_at: string; ends_at: string | null };

const amounts = new Intl.NumberFormat("fa-IR");

export default function ProfilePage() {
  const router = useRouter();
  const { user, profile, role, loading, refreshProfile, signOut } = useSession();
  const [displayName, setDisplayName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [website, setWebsite] = useState("");
  const [publicProfile, setPublicProfile] = useState(false);
  const [showPublicRoles, setShowPublicRoles] = useState(false);
  const [supports, setSupports] = useState<SupportRequest[]>([]);
  const [comments, setComments] = useState<MemberComment[]>([]);
  const [roleBadges, setRoleBadges] = useState<RoleBadge[]>([]);
  const [appointments, setAppointments] = useState<RoleAppointment[]>([]);
  const [busy, setBusy] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { setDisplayName(profile?.display_name || ""); }, [profile?.display_name]);

  useEffect(() => {
    if (!supabase || !user) return;
    let active = true;
    void supabase.from("member_bios").select("headline,bio,city,website,is_public,show_public_roles").eq("id", user.id).maybeSingle().then(({ data }) => {
      if (!active || !data) return;
      setHeadline(data.headline || ""); setBio(data.bio || ""); setCity(data.city || ""); setWebsite(data.website || "");
      setPublicProfile(Boolean(data.is_public)); setShowPublicRoles(Boolean(data.show_public_roles));
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!supabase || !user) return;
    void Promise.all([
      supabase.from("support_requests").select("id, amount_toman, payment_status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
      supabase.from("comments").select("id, content, visible, created_at, posts(title)").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
      supabase.from("user_role_assignments").select("role_code,roles(name,symbol,badge_label)").eq("user_id", user.id).eq("status", "active").lte("starts_at", new Date().toISOString()).order("starts_at", { ascending: false }),
      supabase.rpc("get_my_role_appointments"),
    ]).then(([supportResult, commentResult, roleResult, appointmentResult]) => {
      if (supportResult.data) setSupports(supportResult.data as SupportRequest[]);
      if (commentResult.data) setComments(commentResult.data as unknown as MemberComment[]);
      if (roleResult.data) setRoleBadges(roleResult.data.map((row) => ({ role_code: row.role_code, role: Array.isArray(row.roles) ? row.roles[0] : row.roles })) as RoleBadge[]);
      if (appointmentResult.data) setAppointments(appointmentResult.data as RoleAppointment[]);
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
    const [profileResult, bioResult] = await Promise.all([
      supabase.from("profiles").update({ display_name: displayName.trim() }).eq("id", user.id),
      supabase.from("member_bios").upsert({
        id: user.id, headline: headline.trim(), bio: bio.trim(), city: city.trim(),
        website: website.trim(), is_public: publicProfile, show_public_roles: showPublicRoles,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" }),
    ]);
    setBusy(false);
    if (profileResult.error || bioResult.error) setError("ذخیرهٔ اطلاعات انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.");
    else {
      await refreshProfile();
      setNotice("بیوگرافی و تنظیمات نمایش عمومی ذخیره شد.");
    }
  };

  const changeAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) { setError("عکس پروفایل باید JPG، PNG، WebP یا AVIF باشد."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("حجم عکس پروفایل باید کمتر از ۵ مگابایت باشد."); return; }
    if (!supabase) { setError("اتصال فضای ذخیره‌سازی آماده نیست."); return; }
    setError(""); setNotice(""); setAvatarUploading(true); setAvatarProgress(0);
    try {
      const avatarUrl = await uploadMediaFile(file, "avatars", setAvatarProgress);
      const { error: updateError } = await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("id", user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      setNotice("عکس پروفایل ذخیره شد.");
    } catch {
      setError("عکس بارگذاری نشد؛ اتصال اینترنت و دسترسی حساب را بررسی کن.");
    } finally { setAvatarUploading(false); }
  };

  const respondToAppointment = async (appointment: RoleAppointment, accept: boolean) => {
    if (!supabase) return;
    setError(""); setNotice("");
    const { error: updateError } = await supabase.from("user_role_assignments")
      .update({ status: accept ? "active" : "rejected" }).eq("id", appointment.assignment_id).eq("user_id", user.id);
    if (updateError) setError("ثبت پاسخ به انتصاب انجام نشد. ممکن است فرایند تأیید هنوز کامل نشده باشد.");
    else { setNotice(accept ? "انتصاب پذیرفته شد و نشان فعال شد." : "انتصاب رد شد."); const { data } = await supabase.rpc("get_my_role_appointments"); if (data) setAppointments(data as RoleAppointment[]); await refreshProfile(); }
  };

  return (
    <main className="profile-page">
      <header className="profile-topbar">
        <Link className="brand-lockup" href="/"><BrandMark /><span className="brand-copy"><strong>فرهنگ‌نما</strong><small>روایتِ کارهای خوب</small></span></Link>
        <div className="profile-top-links"><CompactNavigation />{role === "admin" && <Link href="/admin"><ShieldCheck size={15} /> اتاق فرمان <ArrowUpRight size={14} /></Link>}<Link href="/"><ArrowLeft size={15} /> برگشت به روایت‌ها</Link></div>
      </header>
      <div className="profile-layout">
        <aside className="profile-identity-card">
          <span className="profile-avatar-large">{profile?.avatar_url ? <img src={profile.avatar_url} alt="تصویر پروفایل" /> : <UserRound size={31} />}{role === "admin" && <label className="profile-avatar-edit" title="تغییر عکس پروفایل"><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void changeAvatar(event)} disabled={avatarUploading} aria-label="انتخاب عکس پروفایل" />{avatarUploading ? <span>{avatarProgress}٪</span> : <Camera size={15} />}</label>}</span>
          <span className="eyebrow">حساب همراه</span>
          <h1>{profile?.display_name || "همراه فرهنگ"}</h1>
          <p dir="ltr">{user.email}</p>
          <Link className="button button-outline" href={"/people/"+user.id}>پیش‌نمایش رزومهٔ عمومی <ArrowUpRight size={14}/></Link>
          <span className={"member-role-pill" + (role === "admin" ? " is-admin" : "")}>{role === "admin" ? <ShieldCheck size={14} /> : <Flower2 size={14} />}{role === "admin" ? "مدیر فرهنگ‌نما" : "عضو جامعهٔ فرهنگ‌نما"}</span>
          {roleBadges.map((assignment) => assignment.role && <span className="member-role-pill role-assignment-badge" key={assignment.role_code} title="نشان پس از انتصاب پذیرفته‌شده نمایش داده می‌شود؛ مجوز از نقش فعال محاسبه می‌شود.">{assignment.role.symbol} {assignment.role.badge_label}</span>)}
          <div className="identity-divider" />
          <div className="identity-stat-row"><span><MessageCircle size={15} /> نظرها</span><b>{amounts.format(comments.length)}</b></div>
          <div className="identity-stat-row"><span><Heart size={15} /> همراهی‌ها</span><b>{amounts.format(supports.length)}</b></div>
          <button className="signout-link" type="button" onClick={async () => { await signOut(); router.push("/"); }}><LogOut size={16} /> خروج از حساب</button>
        </aside>

        <div className="profile-main">
          {appointments.some((appointment) => ["pending_approval", "pending_acceptance"].includes(appointment.status)) && <section className="profile-surface appointment-surface"><div className="profile-surface-heading"><div><span className="settings-heading-icon lilac"><BadgeCheck size={17} /></span><div><b>انتصاب‌ها</b><small>پذیرش سمت اختیاری است؛ جزئیات و مجوزها را بخوان.</small></div></div></div>{appointments.filter((appointment) => ["pending_approval", "pending_acceptance"].includes(appointment.status)).map((appointment) => <article className="appointment-card" key={appointment.assignment_id}><span className="appointment-badge">{appointment.symbol} {appointment.badge_label}</span><h3>{appointment.role_name}</h3><span className="appointment-status">{appointment.status === "pending_approval" ? "در انتظار تأییدهای لازم" : "در انتظار پاسخ تو"}</span><p>{appointment.appointment_message}</p><p><strong>مسئولیت:</strong> {appointment.duties}</p><p><strong>محدودیت:</strong> {appointment.limitations}</p><p><strong>دلیل انتصاب:</strong> {appointment.reason}</p><p><strong>مجوزهای این سمت:</strong> <span dir="ltr">{appointment.permission_list}</span></p>{appointment.status === "pending_acceptance" && <div className="appointment-actions"><button className="button button-primary" onClick={() => void respondToAppointment(appointment,true)}>پذیرش سمت</button><button className="button button-outline" onClick={() => void respondToAppointment(appointment,false)}>رد انتصاب</button></div>}</article>)}</section>}
          <div className="profile-heading"><span className="eyebrow"><span className="eyebrow-line" /> فضای شخصی تو</span><h2>همراهی‌ات را دنبال کن</h2><p>نامت را ویرایش کن و وضعیت نظرها و حمایت‌هایت را ببین.</p></div>
          {notice && <div className="notice notice-success"><Check size={15} />{notice}</div>}
          {error && <div className="notice notice-error">{error}</div>}
          <form className="profile-edit-card profile-surface" onSubmit={(event) => void saveProfile(event)}>
            <div className="profile-surface-heading"><div><span className="settings-heading-icon green"><UserRound size={17} /></span><div><b>اطلاعات نمایشی</b><small>ایمیل در روایت‌ها نشان داده نمی‌شود.</small></div></div><BadgeCheck size={18} className="profile-verified" /></div>
            <label className="field"><span>نام نمایشی</span><input className="plain-input" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={60} required /></label>
            <label className="field"><span>عنوان کوتاه معرفی</span><input className="plain-input" value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={120} placeholder="مثلاً فعال فرهنگی، نویسنده یا پژوهشگر" /></label>
            <label className="field"><span>دربارهٔ من</span><textarea className="plain-input" value={bio} onChange={(event) => setBio(event.target.value)} maxLength={1200} rows={5} placeholder="مسیر، علاقه‌ها، تجربه‌ها و حوزه‌های فعالیتت را معرفی کن." /></label>
            <div className="member-hub-two-col">
              <label className="field"><span>شهر یا منطقه</span><input className="plain-input" value={city} onChange={(event) => setCity(event.target.value)} maxLength={90} placeholder="اختیاری" /></label>
              <label className="field"><span>وب‌سایت یا پیوند عمومی</span><input className="plain-input" value={website} onChange={(event) => setWebsite(event.target.value)} maxLength={300} dir="ltr" placeholder="https://example.com" /></label>
            </div>
            <label className="member-hub-toggle"><input type="checkbox" checked={publicProfile} onChange={(event) => setPublicProfile(event.target.checked)} /><span><b>نمایش عمومی بیوگرافی</b><small>با غیرفعال‌کردن این گزینه، صفحهٔ معرفی و آثار منتسب در رزومهٔ عمومی نمایش داده نمی‌شوند.</small></span></label>
            <label className="member-hub-toggle"><input type="checkbox" checked={showPublicRoles} onChange={(event) => setShowPublicRoles(event.target.checked)} disabled={!publicProfile} /><span><b>نمایش نشان‌ها و مسئولیت‌های تأییدشده</b><small>فقط انتصاب‌های فعال و پذیرفته‌شده نمایش داده می‌شوند؛ مجوزهای مدیریتی هرگز عمومی نمی‌شوند.</small></span></label>
            <div className="profile-email-row"><span>ایمیل حساب</span><b dir="ltr">{user.email}</b><span className="email-lock"><ShieldCheck size={14} /> خصوصی</span></div>
            <div className="member-hub-actions"><button className="button button-primary" type="submit" disabled={busy}><Save size={15} />{busy ? "در حال ذخیره…" : "ذخیرهٔ بیوگرافی"} <ArrowLeft size={15} /></button><Link className="button button-outline" href={"/people/"+user.id}>پیش‌نمایش صفحهٔ عمومی <ArrowUpRight size={14}/></Link></div>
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
