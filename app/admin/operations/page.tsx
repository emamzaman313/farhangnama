"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpLeft, BookOpenCheck, Check, RefreshCw, Send, TicketCheck } from "lucide-react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type Tab = "faq" | "editorial" | "tickets";
type Faq = { id: string; question: string; answer_short: string; answer: string; category_id: string | null; sources: unknown[]; review_status: string; published: boolean; created_by: string | null };
type Submission = { id: string; title: string; content: string; content_type: string; status: string; author_id: string; current_version: number; created_at: string };
type Ticket = { id: string; subject: string; category: string; status: string; priority: string; assigned_to: string | null; created_at: string };
type TicketMessage = { id: string; author_id: string; is_staff: boolean; body: string; created_at: string };
type Category = { id: string; title: string };

const workflow: Record<string, string> = { submitted: "editing", editing: "source_check", source_check: "specialist_review", specialist_review: "approved", approved: "published" };
const workflowLabel: Record<string, string> = { draft: "پیش‌نویس", submitted: "ارسال‌شده", editing: "ویرایش", source_check: "بررسی منبع", specialist_review: "بررسی تخصصی", approved: "تأییدشده", published: "منتشرشده", rejected: "ردشده", archived: "بایگانی" };

export default function OperationsAdminPage() {
  const { user, role, loading } = useSession();
  const [tab, setTab] = useState<Tab>("faq");
  const [faqs, setFaqs] = useState<Faq[]>([]); const [categories, setCategories] = useState<Category[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]); const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState(""); const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [question, setQuestion] = useState(""); const [shortAnswer, setShortAnswer] = useState(""); const [answer, setAnswer] = useState(""); const [categoryId, setCategoryId] = useState(""); const [sources, setSources] = useState("");
  const [reviewNotes, setReviewNotes] = useState(""); const [ticketReply, setTicketReply] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase || role !== "admin") return;
    setError("");
    const [faqResult, categoryResult, submissionResult, ticketResult] = await Promise.all([
      supabase.from("faq_entries").select("id,question,answer_short,answer,category_id,sources,review_status,published,created_by").order("updated_at", { ascending: false }).limit(100),
      supabase.from("question_categories").select("id,title").eq("active", true).order("sort_order"),
      supabase.from("content_submissions").select("id,title,content,content_type,status,author_id,current_version,created_at").order("updated_at", { ascending: false }).limit(100),
      supabase.from("support_tickets").select("id,subject,category,status,priority,assigned_to,created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (faqResult.error || categoryResult.error || submissionResult.error || ticketResult.error) { setError("بارگذاری صف‌های مدیریتی ناموفق بود. دسترسی و اتصال پایگاه داده را بررسی کن."); return; }
    setFaqs((faqResult.data || []) as Faq[]); setCategories((categoryResult.data || []) as Category[]);
    setSubmissions((submissionResult.data || []) as Submission[]); setTickets((ticketResult.data || []) as Ticket[]);
  }, [role]);

  const loadMessages = useCallback(async (ticketId: string) => {
    if (!supabase || !ticketId) { setMessages([]); return; }
    const { data, error: resultError } = await supabase.from("support_messages").select("id,author_id,is_staff,body,created_at").eq("ticket_id", ticketId).order("created_at");
    if (resultError) setError("پیام‌های این تیکت در دسترس نیستند."); else setMessages((data || []) as TicketMessage[]);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadMessages(selectedTicket); }, [loadMessages, selectedTicket]);

  const createFaq = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user) return;
    const sourceRows = sources.split("\n").map((line) => line.trim()).filter(Boolean).map((url) => ({ url, label: url }));
    if (!sourceRows.length) { setError("برای ثبت FAQ دست‌کم یک منبع https لازم است."); return; }
    if (sourceRows.some((source) => !/^https:\/\//i.test(source.url))) { setError("منابع را به‌شکل نشانی کامل https وارد کن، هر منبع در یک خط."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: saveError } = await supabase.from("faq_entries").insert({ question: question.trim(), answer_short: shortAnswer.trim(), answer: answer.trim(), category_id: categoryId || null, sources: sourceRows, review_status: "pending_review", published: false, created_by: user.id });
    if (saveError) setError("ثبت پیش‌نویس FAQ انجام نشد."); else { setNotice("پاسخ برای بازبینی مستقل فرستاده شد و هنوز عمومی نیست."); setQuestion(""); setShortAnswer(""); setAnswer(""); setSources(""); await load(); }
    setBusy(false);
  };

  const approveFaq = async (faq: Faq) => {
    if (!supabase || !user || faq.created_by === user.id) { setError("نویسنده نمی‌تواند پاسخ خودش را تأیید کند."); return; }
    if (!Array.isArray(faq.sources) || faq.sources.length === 0) { setError("پاسخی بدون منبع را منتشر نمی‌توان کرد."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await supabase.from("faq_entries").update({ review_status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString(), last_reviewed_at: new Date().toISOString(), published: true, published_at: new Date().toISOString() }).eq("id", faq.id).eq("review_status", "pending_review");
    if (updateError) setError("تأیید و انتشار ذخیره نشد."); else { setNotice("پاسخ پس از بازبینی مستقل منتشر شد."); await load(); }
    setBusy(false);
  };

  const reviewSubmission = async (item: Submission, decision: "approved" | "changes_requested" | "rejected") => {
    if (!supabase || !user || item.author_id === user.id) { setError("نویسنده نمی‌تواند محتوای خودش را بازبینی کند."); return; }
    const stage = item.status === "submitted" || item.status === "editing" ? "editorial" : item.status === "source_check" ? "sources" : item.status === "specialist_review" ? "specialist" : "publication";
    const nextStatus = decision === "rejected" ? "rejected" : decision === "changes_requested" ? "editing" : workflow[item.status];
    if (!nextStatus) { setError("این محتوا در مرحله‌ای نیست که این اقدام را بپذیرد."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: reviewError } = await supabase.from("content_reviews").insert({ submission_id: item.id, reviewer_id: user.id, stage, decision, notes: reviewNotes.trim() });
    if (reviewError) { setError("ثبت یادداشت بازبینی انجام نشد."); setBusy(false); return; }
    const changes: Record<string, string> = { status: nextStatus };
    if (decision === "rejected") changes.rejection_reason = reviewNotes.trim() || "بازبینی محتوا";
    if (nextStatus === "published") changes.published_at = new Date().toISOString();
    const { error: updateError } = await supabase.from("content_submissions").update(changes).eq("id", item.id);
    if (updateError) setError("بازبینی ثبت شد، اما تغییر مرحله انجام نشد؛ وضعیت را دوباره بررسی کن."); else { setNotice("مرحلهٔ گردش محتوا به‌روز شد."); setReviewNotes(""); await load(); }
    setBusy(false);
  };

  const updateTicket = async (ticket: Ticket, changes: Record<string, string | null>) => {
    if (!supabase || !user) return; setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await supabase.from("support_tickets").update(changes).eq("id", ticket.id);
    if (updateError) setError("تغییر وضعیت تیکت ذخیره نشد."); else { setNotice("تیکت به‌روز شد."); await load(); }
    setBusy(false);
  };

  const replyToTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user || !selectedTicket || !ticketReply.trim()) return;
    setBusy(true); setError(""); setNotice("");
    const { error: replyError } = await supabase.from("support_messages").insert({ ticket_id: selectedTicket, author_id: user.id, is_staff: true, body: ticketReply.trim() });
    if (replyError) setError("ارسال پاسخ به تیکت انجام نشد."); else { setTicketReply(""); setNotice("پاسخ برای کاربر ثبت شد."); await loadMessages(selectedTicket); }
    setBusy(false);
  };

  if (loading) return <main className="workbench-shell">در حال بارگذاری…</main>;
  if (!user || role !== "admin") return <main className="workbench-shell"><h1>این بخش برای مدیران است</h1><Link href="/login" className="button button-primary">ورود به حساب</Link></main>;
  return <main className="workbench-shell">
    <header className="workbench-header"><div><Link href="/admin" className="workbench-back">اتاق فرمان <ArrowUpLeft size={15} /></Link><h1>محتوا و پشتیبانی</h1><p>پاسخ‌های مستند، بازبینی محتوا و تیکت‌های خصوصی را از یک صف پیگیری کن.</p></div><button className="button button-outline" type="button" onClick={() => void load()}><RefreshCw size={15} /> تازه‌سازی</button></header>
    {(error || notice) && <p className={error ? "dialogue-error" : "dialogue-notice"} role={error ? "alert" : "status"}>{error || notice}</p>}
    <nav className="operations-tabs" aria-label="صف‌های مدیریت">{([["faq", "بانک پاسخ‌ها"], ["editorial", "بازبینی محتوا"], ["tickets", "پشتیبانی"]] as [Tab, string][]).map(([id, label]) => <button key={id} type="button" className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}</button>)}</nav>
    {tab === "faq" && <div className="workbench-layout"><form className="dialogue-card workbench-form" onSubmit={(event) => void createFaq(event)}><h2><BookOpenCheck size={17} /> پاسخ مستند تازه</h2><label>پرسش<input required minLength={4} maxLength={600} value={question} onChange={(event) => setQuestion(event.target.value)} /></label><label>پاسخ کوتاه<textarea required rows={2} maxLength={1200} value={shortAnswer} onChange={(event) => setShortAnswer(event.target.value)} /></label><label>پاسخ کامل<textarea required rows={7} maxLength={20000} value={answer} onChange={(event) => setAnswer(event.target.value)} /></label><label>موضوع<select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">بدون دسته</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select></label><label>منابع (هر نشانی https در یک خط)<textarea rows={3} value={sources} onChange={(event) => setSources(event.target.value)} /></label><button className="button button-primary" disabled={busy}><Send size={15} /> ارسال برای بازبینی</button></form><section className="workbench-queue"><h2>پاسخ‌ها <small>{faqs.length}</small></h2>{faqs.map((faq) => <article className="project-admin-row" key={faq.id}><h3>{faq.question}</h3><p>{faq.answer_short}</p><small>{faq.review_status} · {faq.published ? "عمومی" : "خصوصی"} · {Array.isArray(faq.sources) ? faq.sources.length : 0} منبع</small>{faq.review_status === "pending_review" && faq.created_by !== user.id && <button className="button button-primary" type="button" disabled={busy} onClick={() => void approveFaq(faq)}><Check size={14} /> بازبینی و انتشار</button>}</article>)}</section></div>}
    {tab === "editorial" && <section className="workbench-queue"><h2>گردش محتوا <small>{submissions.length}</small></h2>{submissions.map((item) => <article className="project-admin-row" key={item.id}><h3>{item.title}</h3><p className="submission-preview">{item.content}</p><small>{workflowLabel[item.status] || item.status} · نسخه {item.current_version} · نویسنده {item.author_id.slice(0, 8)}</small>{item.status !== "draft" && item.status !== "published" && item.status !== "rejected" && item.status !== "archived" && item.author_id !== user.id && <div className="editorial-review-actions"><label>یادداشت بازبینی<input value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} placeholder="منبع، ویرایش یا نکتهٔ تخصصی" /></label><div className="appointment-actions"><button className="button button-primary" type="button" disabled={busy} onClick={() => void reviewSubmission(item, "approved")}><Check size={14} /> تأیید مرحله</button><button className="button button-outline" type="button" disabled={busy} onClick={() => void reviewSubmission(item, "changes_requested")}>درخواست اصلاح</button><button className="button button-outline" type="button" disabled={busy} onClick={() => void reviewSubmission(item, "rejected")}>رد محتوا</button></div></div>}</article>)}</section>}
    {tab === "tickets" && <div className="workbench-layout"><section className="workbench-queue"><h2>تیکت‌ها <small>{tickets.length}</small></h2>{tickets.map((ticket) => <article className={"project-admin-row ticket-row" + (selectedTicket === ticket.id ? " selected" : "")} key={ticket.id}><button className="ticket-select" type="button" onClick={() => setSelectedTicket(ticket.id)}><b>{ticket.subject}</b><small>{ticket.category} · {ticket.status} · {ticket.priority} · {new Date(ticket.created_at).toLocaleDateString("fa-IR")}</small></button><div className="appointment-actions"><button className="button button-outline" type="button" disabled={busy} onClick={() => void updateTicket(ticket, { assigned_to: user.id, status: ticket.status === "received" ? "reviewing" : ticket.status })}>پذیرش توسط من</button>{ticket.status !== "closed" && <button className="button button-outline" type="button" disabled={busy} onClick={() => void updateTicket(ticket, { status: "closed", closed_at: new Date().toISOString() })}>بستن</button>}</div></article>)}</section><section className="workbench-queue ticket-thread"><h2><TicketCheck size={17} /> گفت‌وگوی تیکت</h2>{selectedTicket ? <><div className="ticket-messages">{messages.map((message) => <article key={message.id}><small>{message.is_staff ? "پشتیبانی" : "کاربر"} · {new Date(message.created_at).toLocaleString("fa-IR")}</small><p>{message.body}</p></article>)}{messages.length === 0 && <div className="dialogue-empty">پیامی در این تیکت نیست.</div>}</div><form className="workbench-form" onSubmit={(event) => void replyToTicket(event)}><label>پاسخ به کاربر<textarea required rows={4} maxLength={8000} value={ticketReply} onChange={(event) => setTicketReply(event.target.value)} /></label><button className="button button-primary" disabled={busy}><Send size={14} /> ارسال پاسخ</button></form></> : <div className="dialogue-empty">برای دیدن پیام‌های خصوصی، یک تیکت را انتخاب کن.</div>}</section></div>}
  </main>;
}
