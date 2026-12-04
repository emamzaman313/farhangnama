"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, Check, CheckCheck, ExternalLink, Settings2 } from "lucide-react";
import { useSession } from "@/components/Providers";
import { MemberPageFrame, MemberSignInGate } from "@/components/MemberPageFrame";
import { supabase } from "@/lib/supabase";

type Notice = { id:string; notification_type:string; title:string; body:string; href:string|null; read_at:string|null; created_at:string };
type Preference = { notification_type:string; in_app_enabled:boolean; email_enabled:boolean; sms_enabled:boolean };
const labelOf = (value:string) => ({
  question_answer:"پاسخ پرسش", question_assignment:"ارجاع پروندهٔ شبهه", admin_announcement:"پیام مدیریت", admin_warning:"اخطار مدیریت",
  project_update:"به‌روزرسانی پروژه", role_assignment:"انتصاب سازمانی", support_reply:"پاسخ پشتیبانی",
}[value] || value.replace(/[_-]/g," "));

export function NotificationCenter() {
  const { user, loading:authLoading } = useSession();
  const [items,setItems]=useState<Notice[]>([]);
  const [preferences,setPreferences]=useState<Preference[]>([]);
  const [filter,setFilter]=useState<"all"|"unread"|"read">("all");
  const [busy,setBusy]=useState("");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  const load=useCallback(async()=>{
    if(!supabase||!user)return;
    setLoading(true);setError("");
    const [notices,prefs]=await Promise.all([
      supabase.from("notifications").select("id,notification_type,title,body,href,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100),
      supabase.from("notification_preferences").select("notification_type,in_app_enabled,email_enabled,sms_enabled").eq("user_id",user.id),
    ]);
    if(notices.error)setError("اعلان‌ها بارگذاری نشدند. دوباره تلاش کن.");
    else setItems((notices.data||[]) as Notice[]);
    if(prefs.data)setPreferences(prefs.data as Preference[]);
    setLoading(false);
  },[user?.id]);
  useEffect(()=>{void load();},[load]);

  const unread=useMemo(()=>items.filter(item=>!item.read_at).length,[items]);
  const shown=useMemo(()=>items.filter(item=>filter==="all"||(filter==="unread"?!item.read_at:Boolean(item.read_at))),[filter,items]);
  const markRead=async(item:Notice)=>{
    if(!supabase||!user||item.read_at)return;
    setBusy(item.id);setError("");setMessage("");
    const now=new Date().toISOString();
    const result=await supabase.from("notifications").update({read_at:now}).eq("id",item.id).eq("user_id",user.id).is("read_at",null);
    if(result.error)setError("ثبت وضعیت خوانده‌شدن انجام نشد.");
    else setItems(current=>current.map(n=>n.id===item.id?{...n,read_at:now}:n));
    setBusy("");
  };
  const markAll=async()=>{
    if(!supabase||!user||!unread)return;
    setBusy("all");setError("");setMessage("");
    const now=new Date().toISOString();
    const result=await supabase.from("notifications").update({read_at:now}).eq("user_id",user.id).is("read_at",null);
    if(result.error)setError("خواندن همهٔ اعلان‌ها ثبت نشد.");
    else{setItems(current=>current.map(n=>n.read_at? n:{...n,read_at:now}));setMessage("همهٔ اعلان‌ها خوانده‌شده علامت خوردند.");}
    setBusy("");
  };
  const togglePreference=async(type:string,enabled:boolean)=>{
    if(!supabase||!user)return;
    setBusy("pref-"+type);setError("");setMessage("");
    const previous=preferences.find(p=>p.notification_type===type);
    const next={user_id:user.id,notification_type:type,in_app_enabled:enabled,email_enabled:previous?.email_enabled||false,sms_enabled:previous?.sms_enabled||false};
    const result=await supabase.from("notification_preferences").upsert(next,{onConflict:"user_id,notification_type"});
    if(result.error)setError("ذخیرهٔ تنظیم اعلان انجام نشد.");
    else{setPreferences(current=>[...current.filter(p=>p.notification_type!==type),{notification_type:type,in_app_enabled:enabled,email_enabled:next.email_enabled,sms_enabled:next.sms_enabled}]);setMessage("تنظیم اعلان به‌روز شد.");}
    setBusy("");
  };
  if(authLoading)return <main className="member-hub-page"><div className="member-hub-frame"><div className="member-hub-empty"><span className="member-hub-spinner"/></div></div></main>;
  if(!user)return <MemberPageFrame active="/notifications" eyebrow="پیام‌های همراه" title="مرکز اعلان‌ها" description="پیام‌ها و پاسخ‌های مربوط به حسابت را یکجا پیگیری کن."><MemberSignInGate/></MemberPageFrame>;

  const types=[...new Set([...items.map(i=>i.notification_type),...preferences.map(p=>p.notification_type)])];
  return <MemberPageFrame active="/notifications" eyebrow="صندوق پیام هوشمند" title="مرکز اعلان‌ها" description="اعلان‌های حساب، پاسخ پرسش‌ها و پیام‌های مدیریتی را بخوان و تنظیمات داخل برنامه را کنترل کن." actions={<button className="button button-outline" onClick={()=>void markAll()} disabled={!unread||busy==="all"}><CheckCheck size={15}/> خواندن همهٔ اعلان‌ها</button>}>
    {error&&<div className="member-hub-notice error" role="alert">{error}</div>}
    {message&&<div className="member-hub-notice success" role="status"><Check size={14}/>{message}</div>}
    <section className="member-hub-panel">
      <div className="member-hub-panel-head"><div><h2>صندوق ورودی</h2><p>{items.length.toLocaleString("fa-IR")} اعلان · {unread.toLocaleString("fa-IR")} خوانده‌نشده</p></div><span className="member-hub-pill success"><Bell size={12}/>{unread.toLocaleString("fa-IR")} تازه</span></div>
      <div className="member-hub-tabs">{([{v:"all",l:"همه"},{v:"unread",l:"خوانده‌نشده"},{v:"read",l:"خوانده‌شده"}] as const).map(x=><button type="button" className={filter===x.v?"active":""} key={x.v} onClick={()=>setFilter(x.v)}>{x.l}</button>)}</div>
      {loading?<div className="member-hub-empty"><span className="member-hub-spinner"/><b>در حال دریافت اعلان‌ها…</b></div>:shown.length?<div className="member-hub-list">{shown.map(item=><article className={"member-notice-card"+(!item.read_at?" unread":"")} key={item.id}><span><Bell size={16}/></span><div><b>{item.title}</b><p>{item.body}</p><small className="member-hub-pill">{labelOf(item.notification_type)}</small>{item.href?.startsWith("/")&&<p><Link className="text-link" href={item.href}>رفتن به بخش مرتبط <ExternalLink size={12}/></Link></p>}</div><div className="member-hub-actions">{!item.read_at&&<button className="button button-outline" disabled={busy===item.id} onClick={()=>void markRead(item)}><Check size={13}/> خواندم</button>}<time>{new Date(item.created_at).toLocaleDateString("fa-IR",{month:"short",day:"numeric"})}</time></div></article>)}</div>:<div className="member-hub-empty"><span><Bell size={20}/></span><b>در این فیلتر اعلانی وجود ندارد</b><p>اعلان‌های جدید به محض ثبت رویدادهای مرتبط در این صندوق ظاهر می‌شوند.</p></div>}
    </section>
    <section className="member-hub-panel">
      <div className="member-hub-panel-head"><div><h2>تنظیمات اعلان</h2><p>فعلاً فقط اعلان داخل برنامه قابل کنترل است؛ ایمیل و پیامک تا زمان اتصال سرویس واقعی غیرفعال می‌مانند.</p></div><Settings2 size={18}/></div>
      {types.length?types.map(type=>{const pref=preferences.find(p=>p.notification_type===type);return <div className="member-hub-row" key={type}><span className="member-stat-icon"><Bell size={15}/></span><span className="member-hub-row-main"><b>{labelOf(type)}</b><p>دریافت این نوع پیام در صندوق فرهنگ‌نما</p></span><label className="member-hub-toggle"><input type="checkbox" checked={pref?.in_app_enabled??true} disabled={busy==="pref-"+type} onChange={e=>void togglePreference(type,e.target.checked)}/><b>داخل برنامه</b></label><span className="member-hub-muted" title="سرویس هنوز پیکربندی نشده">ایمیل/پیامک غیرفعال</span></div>}) : <div className="member-hub-empty"><span><Settings2 size={20}/></span><b>تنظیم پیش‌فرض فعال است</b><p>پس از دریافت نخستین اعلان، می‌توانی دسته‌های موجود را از اینجا تنظیم کنی.</p></div>}
    </section>
  </MemberPageFrame>;
}
