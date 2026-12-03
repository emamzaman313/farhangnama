"use client";
import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, LockKeyhole, MessageSquareText, PlusCircle, Send, ShieldCheck } from "lucide-react";
import { useSession } from "@/components/Providers";
import { MemberPageFrame, MemberSignInGate } from "@/components/MemberPageFrame";
import { supabase } from "@/lib/supabase";
type Ticket={id:string;subject:string;category:string;status:string;priority:string;created_at:string;updated_at:string;closed_at:string|null};
type Msg={id:string;ticket_id:string;author_id:string;is_staff:boolean;body:string;created_at:string};
type Privacy={id:string;request_type:string;status:string;details:string;created_at:string};
const ticketStatus:Record<string,string>={received:"دریافت‌شده",reviewing:"در حال بررسی",needs_information:"نیازمند اطلاعات",answered:"پاسخ داده‌شده",closed:"بسته‌شده"};
const privacyStatus:Record<string,string>={received:"ثبت‌شده",reviewing:"در حال بررسی",completed:"تکمیل‌شده",rejected:"ردشده"};
const privacyType:Record<string,string>={access:"دریافت نسخهٔ اطلاعات",correction:"اصلاح اطلاعات",delete:"درخواست حذف اطلاعات",anonymize:"ناشناس‌سازی اطلاعات"};
export function MemberSupportCenter(){
 const {user,loading:authLoading}=useSession();
 const [tickets,setTickets]=useState<Ticket[]>([]);const [messages,setMessages]=useState<Msg[]>([]);const [requests,setRequests]=useState<Privacy[]>([]);
 const [selected,setSelected]=useState("");const [subject,setSubject]=useState("");const [category,setCategory]=useState("فنی");const [body,setBody]=useState("");const [reply,setReply]=useState("");const [privacyKind,setPrivacyKind]=useState("access");const [privacyDetails,setPrivacyDetails]=useState("");
 const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  if(!user||!supabase)return;
  setLoading(true);
  const [t,p]=await Promise.all([
   supabase.from("support_tickets").select("id,subject,category,status,priority,created_at,updated_at,closed_at").eq("user_id",user.id).order("updated_at",{ascending:false}),
   supabase.from("privacy_requests").select("id,request_type,status,details,created_at").eq("user_id",user.id).order("created_at",{ascending:false}),
  ]);
  if(t.error)setError("تیکت‌ها بارگذاری نشدند.");
  else{setTickets((t.data||[]) as Ticket[]);if(!selected&&t.data?.length)setSelected(t.data[0].id);}
  if(p.data)setRequests(p.data as Privacy[]);
  setLoading(false);
 },[user?.id,selected]);
 useEffect(()=>{if(user)void load();else setLoading(false);},[user?.id,load]);
 useEffect(()=>{
  if(!user||!supabase||!selected)return;
  let active=true;
  void supabase.from("support_messages").select("id,ticket_id,author_id,is_staff,body,created_at").eq("ticket_id",selected).order("created_at",{ascending:true}).then(({data,error})=>{if(!active)return;if(error)setError("گفت‌وگوی این تیکت در دسترس نیست.");else setMessages((data||[]) as Msg[]);});
  return()=>{active=false;};
 },[user?.id,selected]);
 const createTicket=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase||!user)return;
  if(subject.trim().length<4||body.trim().length<5){setError("عنوان دست‌کم ۴ نویسه و شرح دست‌کم ۵ نویسه داشته باشد.");return;}
  setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.from("support_tickets").insert({user_id:user.id,subject:subject.trim(),category,status:"received",priority:"normal"}).select("id").single();
  if(error)setError("ساخت تیکت انجام نشد.");
  else{
   const msg=await supabase.from("support_messages").insert({ticket_id:data.id,author_id:user.id,is_staff:false,body:body.trim()});
   if(msg.error)setError("تیکت ساخته شد، اما شرح اولیه ثبت نشد. از بخش پاسخ همین تیکت دوباره ارسال کن.");
   else setNotice("درخواست پشتیبانی ثبت شد.");
   setSubject("");setBody("");await load();setSelected(data.id);
  }
  setBusy(false);
 };
 const sendReply=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase||!user||!selected||!reply.trim())return;
  const ticket=tickets.find(t=>t.id===selected);if(ticket?.status==="closed"){setError("این تیکت بسته شده است و پاسخ تازه نمی‌پذیرد.");return;}
  setBusy(true);setError("");const {error}=await supabase.from("support_messages").insert({ticket_id:selected,author_id:user.id,is_staff:false,body:reply.trim()});
  if(error)setError("ارسال پیام انجام نشد.");else{setReply("");const {data}=await supabase.from("support_messages").select("id,ticket_id,author_id,is_staff,body,created_at").eq("ticket_id",selected).order("created_at",{ascending:true});setMessages((data||[]) as Msg[]);setNotice("پیامت به پرونده اضافه شد.");}
  setBusy(false);
 };
 const createPrivacy=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase||!user)return;
  setBusy(true);setError("");const {error}=await supabase.from("privacy_requests").insert({user_id:user.id,request_type:privacyKind,details:privacyDetails.trim(),status:"received"});
  if(error)setError("ثبت درخواست حریم خصوصی انجام نشد.");else{setPrivacyDetails("");setNotice("درخواست حریم خصوصی ثبت شد و برای رسیدگی در صف قرار گرفت.");await load();}
  setBusy(false);
 };
 if(authLoading)return <main className="member-hub-page"><div className="member-hub-frame"><div className="member-hub-empty"><span className="member-hub-spinner"/></div></div></main>;
 if(!user)return <MemberPageFrame active="/support-center" eyebrow="مرکز خدمات اعضا" title="پشتیبانی و حریم خصوصی" description="تیکت خصوصی و درخواست‌های مربوط به داده‌ها را پیگیری کن."><MemberSignInGate/></MemberPageFrame>;
 const current=tickets.find(t=>t.id===selected);
 return <MemberPageFrame active="/support-center" eyebrow="مرکز خدمات خصوصی اعضا" title="پشتیبانی، پیگیری و حریم خصوصی" description="پرونده‌های پشتیبانی و درخواست‌های مرتبط با اطلاعات حساب در اینجا نگهداری می‌شوند؛ هیچ درخواست حذفی بی‌بررسی اجرا نمی‌شود.">
  {error&&<div className="member-hub-notice error" role="alert">{error}</div>}{notice&&<div className="member-hub-notice success" role="status">{notice}</div>}
  <div className="member-hub-two-col">
   <section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>گفت‌وگو با پشتیبانی</h2><p>برای هر موضوع یک تیکت بساز؛ پاسخ‌ها در همان پرونده می‌مانند.</p></div><LifeBuoy size={18}/></div>
    <form className="member-hub-form" onSubmit={createTicket}>
     <div className="member-hub-field"><label htmlFor="ticket-subject">موضوع درخواست</label><input id="ticket-subject" value={subject} onChange={e=>setSubject(e.target.value)} minLength={4} maxLength={180} required placeholder="مثلاً مشکل ورود به حساب"/></div>
     <div className="member-hub-field"><label htmlFor="ticket-category">دسته</label><select id="ticket-category" value={category} onChange={e=>setCategory(e.target.value)}><option>فنی</option><option>حساب کاربری</option><option>محتوا</option><option>پروژه‌ها و مشارکت</option><option>سایر</option></select></div>
     <div className="member-hub-field"><label htmlFor="ticket-body">شرح موضوع</label><textarea id="ticket-body" value={body} onChange={e=>setBody(e.target.value)} minLength={5} maxLength={5000} required placeholder="جزئیات لازم برای رسیدگی را بنویس…"/></div>
     <button className="button button-primary" type="submit" disabled={busy}><PlusCircle size={14}/> ثبت تیکت خصوصی</button>
    </form>
   </section>
   <section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>تیکت‌های من</h2><p>انتخاب یک پرونده برای دیدن گفتگو.</p></div><span className="member-hub-pill">{tickets.length.toLocaleString("fa-IR")}</span></div>
    {loading?<div className="member-hub-empty"><span className="member-hub-spinner"/></div>:tickets.length?<div className="member-hub-list">{tickets.map(t=><button type="button" className="member-hub-row" key={t.id} onClick={()=>setSelected(t.id)} style={{width:"100%",textAlign:"start",background:"transparent",border:0,cursor:"pointer"}}><span className="member-stat-icon"><MessageSquareText size={15}/></span><span className="member-hub-row-main"><b>{t.subject}</b><p>{t.category} · {new Date(t.created_at).toLocaleDateString("fa-IR")}</p></span><span className={"member-hub-pill "+(t.status==="answered"?"success":t.status==="closed"?"":"warning")}>{ticketStatus[t.status]||t.status}</span></button>)}</div>:<div className="member-hub-empty"><span><LifeBuoy size={20}/></span><b>تیکتی ثبت نشده است</b><p>فرم سمت راست را برای ایجاد نخستین درخواست تکمیل کن.</p></div>}
   </section>
  </div>
  {current&&<section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>{current.subject}</h2><p>{ticketStatus[current.status]||current.status} · {current.category}</p></div><span className="member-hub-pill"><LockKeyhole size={12}/> خصوصی</span></div>
   <div className="member-support-thread">{messages.map(m=><article key={m.id} className={"member-support-message"+(m.author_id===user.id?" mine":"")}><small>{m.is_staff?"پشتیبانی فرهنگ‌نما":"پیام من"} · {new Date(m.created_at).toLocaleString("fa-IR")}</small>{m.body}</article>)}</div>
   {current.status!=="closed"&&<form className="member-hub-form" onSubmit={sendReply}><div className="member-hub-field"><label htmlFor="ticket-reply">پاسخ یا توضیح تکمیلی</label><textarea id="ticket-reply" value={reply} onChange={e=>setReply(e.target.value)} maxLength={5000} required placeholder="پیام خود را بنویس…"/></div><button className="button button-primary" type="submit" disabled={busy}><Send size={14}/> ارسال پیام</button></form>}
  </section>}
  <section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>درخواست‌های حریم خصوصی</h2><p>درخواست دسترسی، اصلاح، حذف یا ناشناس‌سازی اطلاعات حساب.</p></div><ShieldCheck size={18}/></div>
   <div className="member-hub-two-col">
    <form className="member-hub-form" onSubmit={createPrivacy}><div className="member-hub-field"><label htmlFor="privacy-kind">نوع درخواست</label><select id="privacy-kind" value={privacyKind} onChange={e=>setPrivacyKind(e.target.value)}>{Object.entries(privacyType).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></div><div className="member-hub-field"><label htmlFor="privacy-details">توضیحات تکمیلی</label><textarea id="privacy-details" value={privacyDetails} onChange={e=>setPrivacyDetails(e.target.value)} maxLength={2000} placeholder="مواردی که برای شناسایی و رسیدگی لازم است…"/></div><button className="button button-outline" disabled={busy} type="submit"><ShieldCheck size={14}/> ثبت درخواست</button><small className="member-hub-muted">درخواست حذف یا ناشناس‌سازی پس از بررسی مالک داده انجام می‌شود و این فرم فوراً چیزی را پاک نمی‌کند.</small></form>
    <div>{requests.length?<div className="member-hub-list">{requests.map(r=><article className="member-hub-row" key={r.id}><span className="member-stat-icon"><LockKeyhole size={15}/></span><span className="member-hub-row-main"><b>{privacyType[r.request_type]||r.request_type}</b><p>{r.details||"بدون توضیح تکمیلی"} · {new Date(r.created_at).toLocaleDateString("fa-IR")}</p></span><span className="member-hub-pill">{privacyStatus[r.status]||r.status}</span></article>)}</div>:<div className="member-hub-empty"><span><ShieldCheck size={20}/></span><b>درخواست ثبت‌شده‌ای نداری</b><p>درخواست‌های حریم خصوصی پس از ثبت در اینجا قابل پیگیری‌اند.</p></div>}</div>
   </div>
  </section>
 </MemberPageFrame>;
}
