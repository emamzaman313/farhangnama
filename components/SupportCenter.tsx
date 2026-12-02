"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpLeft, LifeBuoy, Plus, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { useSession } from "@/components/Providers";
import { SiteHeader } from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";

type Ticket = { id: string; subject: string; category: string; status: string; priority: string; created_at: string; closed_at: string | null };
type Message = { id: string; is_staff: boolean; body: string; created_at: string };
const statusNames: Record<string, string> = { received: "ثبت‌شده", reviewing: "در حال بررسی", needs_information: "نیازمند اطلاعات", answered: "پاسخ‌داده‌شده", closed: "بسته" };
const categories = ["حساب کاربری", "حریم خصوصی", "پروژه‌های فرهنگی", "کمک مالی", "گزارش مشکل فنی", "سایر"];

export function SupportCenter() {
  const { user, loading } = useSession();
  const [tickets, setTickets] = useState<Ticket[]>([]); const [selectedId, setSelectedId] = useState(""); const [messages, setMessages] = useState<Message[]>([]);
  const [subject, setSubject] = useState(""); const [category, setCategory] = useState(categories[0]); const [firstMessage, setFirstMessage] = useState(""); const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false); const [loadingTickets, setLoadingTickets] = useState(true); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const loadTickets = useCallback(async () => {
    if (!supabase || !user) { setTickets([]); setLoadingTickets(false); return; }
    const { data, error: resultError } = await supabase.from("support_tickets").select("id,subject,category,status,priority,created_at,closed_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
    if (resultError) setError("درخواست‌های پشتیبانی بارگذاری نشدند."); else { const rows = (data || []) as Ticket[]; setTickets(rows); if (!selectedId && rows[0]) setSelectedId(rows[0].id); }
    setLoadingTickets(false);
  }, [selectedId, user]);
  const loadMessages = useCallback(async () => {
    if (!supabase || !user || !selectedId) { setMessages([]); return; }
    const { data, error: resultError } = await supabase.from("support_messages").select("id,is_staff,body,created_at").eq("ticket_id", selectedId).order("created_at");
    if (resultError) setError("پیام‌های این درخواست در دسترس نیستند."); else setMessages((data || []) as Message[]);
  }, [selectedId, user]);
  useEffect(() => { void loadTickets(); }, [loadTickets]);
  useEffect(() => { void loadMessages(); }, [loadMessages]);

  const createTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user) return; setBusy(true); setError(""); setNotice("");
    const { data, error: createError } = await supabase.from("support_tickets").insert({ user_id: user.id, subject: subject.trim(), category, status: "received", priority: "normal" }).select("id").single();
    if (createError || !data) { setError("ثبت درخواست پشتیبانی انجام نشد."); setBusy(false); return; }
    const { error: messageError } = await supabase.from("support_messages").insert({ ticket_id: data.id, author_id: user.id, is_staff: false, body: firstMessage.trim() });
    if (messageError) setError("درخواست ساخته شد اما پیام اول ذخیره نشد؛ آن را از فهرست باز کن و دوباره بفرست.");
    else { setNotice("درخواست خصوصی ثبت شد. پاسخ تیم در همین صفحه می‌آید."); setSubject(""); setFirstMessage(""); setSelectedId(data.id); }
    await loadTickets(); setBusy(false);
  };
  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user || !selectedId || !reply.trim()) return; setBusy(true); setError(""); setNotice("");
    const { error: replyError } = await supabase.from("support_messages").insert({ ticket_id: selectedId, author_id: user.id, is_staff: false, body: reply.trim() });
    if (replyError) setError("ارسال پیام انجام نشد."); else { setReply(""); setNotice("پیامت به پروندهٔ خصوصی اضافه شد."); await loadMessages(); }
    setBusy(false);
  };

  return <main className="support-page site-shell"><div className="site-frame"><SiteHeader compact onDonate={()=>{window.location.href="/#feed";}} onQr={()=>{window.location.href="/#feed";}}/><div className="support-shell"><header className="workbench-header"><div><Link href="/" className="workbench-back">صفحهٔ اصلی <ArrowUpLeft size={15}/></Link><span className="eyebrow">پشتیبانی اعضا</span><h1>درخواستت را خصوصی پیگیری کن</h1><p>فقط حساب تو و کارکنان مجاز به پیام‌های این پرونده دسترسی دارند.</p></div><ShieldCheck size={23}/></header>
    {(error||notice)&&<p className={error?"dialogue-error":"dialogue-notice"} role={error?"alert":"status"}>{error||notice}</p>}
    {loading?<div className="dialogue-empty">در حال بارگذاری حساب…</div>:!user?<section className="support-login-card"><LifeBuoy size={28}/><h2>ورود برای پیگیری خصوصی</h2><p>تیکت پشتیبانی به حساب کاربری وصل می‌شود تا پیام‌ها فقط برای خودت و تیم مجاز قابل دیدن باشد.</p><Link className="button button-primary" href="/login">ورود یا عضویت <ArrowLeft size={15}/></Link></section>:<div className="support-workspace"><form className="dialogue-card workbench-form" onSubmit={(event)=>void createTicket(event)}><h2><Plus size={16}/> درخواست تازه</h2><label>موضوع<input required minLength={4} maxLength={180} value={subject} onChange={(event)=>setSubject(event.target.value)}/></label><label>دسته‌بندی<select value={category} onChange={(event)=>setCategory(event.target.value)}>{categories.map((item)=><option key={item}>{item}</option>)}</select></label><label>شرح درخواست<textarea required minLength={1} maxLength={8000} rows={6} value={firstMessage} onChange={(event)=>setFirstMessage(event.target.value)}/></label><button className="button button-primary" disabled={busy}><Send size={15}/>{busy?"در حال ثبت…":"ثبت خصوصی درخواست"}</button></form>
      <section className="support-ticket-panel"><div className="support-ticket-list"><div className="support-panel-heading"><h2>درخواست‌های من</h2><button className="button button-outline" type="button" disabled={loadingTickets} onClick={()=>{setLoadingTickets(true);void loadTickets();}}><RefreshCw size={14}/></button></div>{loadingTickets?<div className="dialogue-empty">در حال دریافت…</div>:tickets.map((ticket)=><button type="button" className={"support-ticket-choice"+(ticket.id===selectedId?" selected":"")} key={ticket.id} onClick={()=>setSelectedId(ticket.id)}><b>{ticket.subject}</b><small>{ticket.category} · {statusNames[ticket.status]||ticket.status}</small><small>{new Date(ticket.created_at).toLocaleDateString("fa-IR")}</small></button>)}{!loadingTickets&&!tickets.length&&<div className="dialogue-empty">هنوز درخواستی ثبت نکرده‌ای.</div>}</div>
      <section className="support-thread"><h2>{tickets.find((ticket)=>ticket.id===selectedId)?.subject||"گفت‌وگو با پشتیبانی"}</h2>{selectedId?<><div className="support-messages">{messages.map((message)=><article className={message.is_staff?"staff":"member"} key={message.id}><small>{message.is_staff?"تیم پشتیبانی":"شما"} · {new Date(message.created_at).toLocaleString("fa-IR")}</small><p>{message.body}</p></article>)}{!messages.length&&<div className="dialogue-empty">هنوز پیامی در این درخواست نیست.</div>}</div>{tickets.find((ticket)=>ticket.id===selectedId)?.status!=="closed"&&<form className="workbench-form" onSubmit={(event)=>void sendReply(event)}><label>پیام تازه<textarea required rows={3} maxLength={8000} value={reply} onChange={(event)=>setReply(event.target.value)}/></label><button className="button button-primary" disabled={busy}><Send size={14}/> ارسال پیام</button></form>}</>:<div className="dialogue-empty">برای دیدن پیام‌ها یک درخواست را انتخاب کن.</div>}</section></section></div>}</div></div></main>;
}
