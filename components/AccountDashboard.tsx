"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, Bell, BookMarked, BriefcaseBusiness, CheckCircle2, FileText, HeartHandshake, MessageCircle, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { useSession } from "@/components/Providers";
import { MemberPageFrame, MemberSignInGate } from "@/components/MemberPageFrame";
import { supabase } from "@/lib/supabase";

type Counts = { comments: number; saved: number; questions: number; projects: number; tasks: number; drafts: number; unread: number; published: number };
type Notice = { id: string; title: string; body: string; created_at: string; href: string | null };
const emptyCounts: Counts = { comments: 0, saved: 0, questions: 0, projects: 0, tasks: 0, drafts: 0, unread: 0, published: 0 };

export function AccountDashboard() {
  const { user, profile, loading: authLoading, role } = useSession();
  const [counts, setCounts] = useState(emptyCounts);
  const [recent, setRecent] = useState<Notice[]>([]);
  const [activeRoles, setActiveRoles] = useState<{name:string;symbol:string;badge_label:string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || !supabase) { setLoading(false); return; }
    let active = true;
    const client = supabase;
    const count = async (table: string, field: string, value: string, extra?: (query: any) => any) => {
      let query = client.from(table).select("*", { count: "exact", head: true }).eq(field, value);
      if (extra) query = extra(query);
      const result = await query;
      return result.error ? 0 : (result.count || 0);
    };
    void (async () => {
      setLoading(true); setError("");
      try {
        const [comments, saved, questions, projects, tasks, drafts, unread, published, notices, roles] = await Promise.all([
          count("comments", "user_id", user.id),
          count("saved_stories", "user_id", user.id),
          count("community_questions", "created_by", user.id),
          count("project_members", "user_id", user.id, q => q.eq("status", "active")),
          count("project_tasks", "assigned_to", user.id, q => q.neq("status", "done").neq("status", "cancelled")),
          count("content_submissions", "author_id", user.id, q => q.in("status", ["draft", "submitted", "editing", "source_check", "specialist_review"])),
          count("notifications", "user_id", user.id, q => q.is("read_at", null)),
          count("posts", "author_id", user.id, q => q.eq("published", true)),
          client.from("notifications").select("id,title,body,created_at,href").eq("user_id", user.id).order("created_at", { ascending: false }).limit(4),
          client.from("user_role_assignments").select("roles(name,symbol,badge_label)").eq("user_id", user.id).eq("status", "active").lte("starts_at", new Date().toISOString()),
        ]);
        if (!active) return;
        setCounts({ comments, saved, questions, projects, tasks, drafts, unread, published });
        setRecent((notices.data || []) as Notice[]);
        setActiveRoles((roles.data || []).map((r:any) => Array.isArray(r.roles) ? r.roles[0] : r.roles).filter(Boolean));
        if (notices.error) setError("آخرین اعلان‌ها در دسترس نبودند؛ آمار حساب همچنان قابل مشاهده است.");
      } catch {
        if (active) setError("بارگذاری بخشی از اطلاعات حساب انجام نشد. اتصال را بررسی کن و دوباره وارد شو.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [user?.id]);

  if (authLoading) return <main className="member-hub-page"><div className="member-hub-frame"><div className="member-hub-empty"><span className="member-hub-spinner"/><b>فضای همراه در حال آماده‌شدن است…</b></div></div></main>;
  if (!user) return <MemberPageFrame eyebrow="فضای همراهان" title="خانهٔ همراه" description="همهٔ مسیرهای شخصی فرهنگ‌نما از اینجا در دسترس‌اند."><MemberSignInGate/></MemberPageFrame>;

  const statCards = [
    {label:"نظرهای من",value:counts.comments,desc:"در انتظار بررسی یا منتشرشده",Icon:MessageCircle},
    {label:"روایت‌های ذخیره‌شده",value:counts.saved,desc:"برای بازگشت و مطالعه",Icon:BookMarked},
    {label:"پرسش‌های من",value:counts.questions,desc:"پرونده‌های ثبت‌شده",Icon:Activity},
    {label:"پروژه‌های فعال",value:counts.projects,desc:"مشارکت‌های پذیرفته‌شده",Icon:BriefcaseBusiness},
    {label:"وظایف باز",value:counts.tasks,desc:"کارهای محول‌شده",Icon:CheckCircle2},
    {label:"پیش‌نویس‌های محتوا",value:counts.drafts,desc:"در گردش کار محتوا",Icon:FileText},
    {label:"اعلان‌های خوانده‌نشده",value:counts.unread,desc:"پیام‌های تازه",Icon:Bell},
    {label:"روایت‌های منتشرشده",value:counts.published,desc:"آثار منتسب به حساب",Icon:Sparkles},
  ];
  return <MemberPageFrame active="/account" eyebrow="داشبورد یکپارچهٔ شخصی" title={"خوش آمدی، "+(profile?.display_name || "همراه فرهنگ")+"!"} description="وضعیت مشارکت‌ها، کارهای جاری، اعلان‌ها و ابزارهای شخصی‌ات را در یک نگاه ببین." actions={<Link className="button button-outline" href="/profile"><UserRound size={15}/> ویرایش بیوگرافی</Link>}>
    {error && <div className="member-hub-notice error" role="status">{error}</div>}
    <section className="member-hub-panel">
      <div className="member-hub-panel-head"><div><h2>نمای کلی همراهی</h2><p>آمار از داده‌های واقعی حساب تو خوانده می‌شود؛ دادهٔ نمایشی یا امتیاز ساختگی نداریم.</p></div><span className="member-hub-pill success"><Activity size={12}/> زنده از پایگاه داده</span></div>
      {loading ? <div className="member-hub-empty"><span className="member-hub-spinner"/><b>در حال جمع‌آوری آمار…</b></div> : <div className="member-hub-grid">{statCards.map(({label,value,desc,Icon})=><article className="member-stat-card" key={label}><span>{label}<i className="member-stat-icon"><Icon size={16}/></i></span><strong>{value.toLocaleString("fa-IR")}</strong><small>{desc}</small></article>)}</div>}
    </section>
    <section className="member-hub-panel">
      <div className="member-hub-panel-head"><div><h2>مسیرهای اصلی تو</h2><p>هر ابزار یک فضای کاری مستقل دارد.</p></div></div>
      <div className="member-shortcuts">
        <Link className="member-shortcut" href="/profile"><span><UserRound size={18}/></span><span><b>هویت و بیوگرافی</b><small>ساخت صفحهٔ معرفی عمومی</small></span></Link>
        <Link className="member-shortcut" href={"/people/"+user.id}><span><ShieldCheck size={18}/></span><span><b>رزومهٔ فرهنگی</b><small>نمایش مشارکت‌های تأییدشده</small></span></Link>
        <Link className="member-shortcut" href="/notifications"><span><Bell size={18}/></span><span><b>مرکز اعلان‌ها</b><small>{counts.unread.toLocaleString("fa-IR")} اعلان خوانده‌نشده</small></span></Link>
        <Link className="member-shortcut" href="/library"><span><BookMarked size={18}/></span><span><b>کتابخانهٔ من</b><small>مدیریت روایت‌های نشان‌شده</small></span></Link>
        <Link className="member-shortcut" href="/participation"><span><BriefcaseBusiness size={18}/></span><span><b>میز مشارکت</b><small>پروژه‌ها و وظایف محول‌شده</small></span></Link>
        <Link className="member-shortcut" href="/studio"><span><FileText size={18}/></span><span><b>کارگاه تولید محتوا</b><small>پیش‌نویس و ارسال اثر</small></span></Link>
        <Link className="member-shortcut" href="/support-center"><span><HeartHandshake size={18}/></span><span><b>مرکز پشتیبانی</b><small>تیکت‌ها و درخواست‌های حریم خصوصی</small></span></Link>
        {role==="admin" && <Link className="member-shortcut" href="/admin"><span><ShieldCheck size={18}/></span><span><b>اتاق فرمان</b><small>ابزارهای مدیریت سامانه</small></span></Link>}
      </div>
    </section>
    <section className="member-hub-panel">
      <div className="member-hub-panel-head"><div><h2>نشان‌های سازمانی فعال</h2><p>نشان‌ها از انتصاب‌های فعال و پذیرفته‌شده خوانده می‌شوند.</p></div></div>
      {activeRoles.length ? <div className="member-hub-actions">{activeRoles.map((item:any,i)=><span className="member-hub-pill success" key={i}>{item.symbol} {item.badge_label || item.name}</span>)}</div> : <div className="member-hub-empty"><span><ShieldCheck size={20}/></span><b>هنوز نشان سازمانی فعالی نداری</b><p>در صورت انتصاب و پذیرش رسمی یک مسئولیت، نشان آن در این بخش نمایش داده می‌شود.</p></div>}
    </section>
    <section className="member-hub-panel">
      <div className="member-hub-panel-head"><div><h2>تازه‌ترین اعلان‌ها</h2><p>آخرین پیام‌های مرتبط با حساب.</p></div><Link className="text-link" href="/notifications">همهٔ اعلان‌ها</Link></div>
      {recent.length ? <div className="member-hub-list">{recent.map(item=><Link className="member-hub-row" href={item.href?.startsWith("/")?item.href:"/notifications"} key={item.id}><span className="member-stat-icon"><Bell size={15}/></span><span className="member-hub-row-main"><b>{item.title}</b><p>{item.body}</p></span><time className="member-hub-muted">{new Date(item.created_at).toLocaleDateString("fa-IR")}</time></Link>)}</div> : <div className="member-hub-empty"><span><Bell size={20}/></span><b>اعلان تازه‌ای نداری</b><p>پیام‌های مربوط به درخواست‌ها و فعالیت‌ها در اینجا جمع می‌شوند.</p></div>}
    </section>
  </MemberPageFrame>;
}
