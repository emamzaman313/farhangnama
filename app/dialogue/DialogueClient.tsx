"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpLeft, BookOpenText, Check, Copy, LockKeyhole, MessageCircleQuestion, Search, Send } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { QuestionSources } from "@/components/QuestionSources";
import { supabase } from "@/lib/supabase";

type Category = { id: string; title: string };
type Faq = { id: string; question: string; answer_short: string; answer: string; category_id: string | null; sources: unknown[] };
type DialogueMessage = { id: string; author_kind: string; body: string; answer_short?: string; sources?: unknown[]; created_at: string };
type TrackedQuestion = { id: string; title: string; body: string; status: string; is_published: boolean; published_question: string | null; published_answer_short: string | null; published_answer: string | null; sources: unknown[] };
type Lookup = { question: TrackedQuestion; messages: DialogueMessage[] };

const statusNames: Record<string, string> = {
  received: "دریافت شد", triage: "در صف بررسی اولیه", categorized: "موضوع‌بندی شد", assigned: "به کارشناس ارجاع شد",
  researching: "در حال بررسی منابع", awaiting_specialist: "در انتظار بررسی تخصصی", reviewing: "در بازبینی پاسخ",
  answer_ready: "پاسخ آمادهٔ بررسی است", answered: "پاسخ داده شد", awaiting_user: "در انتظار پیام شما",
  needs_clarification: "برای ادامه به توضیح بیشتری نیاز است", reopened: "دوباره باز شده", resolved: "رسیدگی کامل شد",
  closed: "بسته شد", spam: "قابل رسیدگی نیست",
};
const safeText = (value: string) => value.replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\u200f\u200e]/g, " ").toLocaleLowerCase("fa-IR");

export default function DialoguePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public_request">("private");
  const [shareConsent, setShareConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [reply, setReply] = useState("");
  const [copied, setCopied] = useState(false);

  const refreshLookup = useCallback(async (value: string) => {
    if (!supabase || !value) return;
    const { data, error: requestError } = await supabase.functions.invoke("dialogue", { body: { action: "lookup", token: value } });
    if (requestError) throw new Error(requestError.message || "نمایش وضعیت فعلاً ممکن نیست.");
    if (data?.error) throw new Error(data.error);
    setLookup(data as Lookup); setToken(value); setTokenInput(value);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void Promise.all([
      supabase.from("question_categories").select("id,title").eq("active", true).order("sort_order"),
      supabase.from("faq_entries").select("id,question,answer_short,answer,category_id,sources").eq("published", true).eq("review_status", "approved").order("published_at", { ascending: false }),
    ]).then(([categoryResult, faqResult]) => {
      if (!active) return;
      if (!categoryResult.error) setCategories((categoryResult.data || []) as Category[]);
      if (!faqResult.error) setFaqs((faqResult.data || []) as Faq[]);
    });
    const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("token");
    const saved = fromHash || window.localStorage.getItem("farhangnama-dialogue-token") || "";
    if (saved) void refreshLookup(saved).catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [refreshLookup]);

  const shownFaqs = useMemo(() => {
    const q = safeText(search.trim());
    return faqs.filter((faq) => !q || safeText(`${faq.question} ${faq.answer_short} ${faq.answer}`).includes(q));
  }, [faqs, search]);

  const ask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    if (!supabase) { setError("اتصال فرهنگ‌نما به سرویس پرسش‌وپاسخ هنوز تنظیم نشده است."); setBusy(false); return; }
    const { data, error: requestError } = await supabase.functions.invoke("dialogue", { body: { action: "create", title, body, categoryId, visibility, shareConsent } });
    if (requestError || data?.error || !data?.token) { setError(data?.error || requestError?.message || "ثبت پرسش انجام نشد."); setBusy(false); return; }
    const newToken = String(data.token);
    setToken(newToken); setTokenInput(newToken); setNotice("پرسشت ثبت شد. این کد پیگیری را همین حالا در جای امنی نگه دار؛ بعداً فقط با این کد می‌توانی وضعیت و پاسخ خصوصی را ببینی.");
    window.localStorage.setItem("farhangnama-dialogue-token", newToken);
    window.history.replaceState(null, "", `${window.location.pathname}#token=${encodeURIComponent(newToken)}`);
    setTitle(""); setBody(""); setShareConsent(false); setVisibility("private");
    await refreshLookup(newToken).catch(() => undefined); setBusy(false);
  };
  const findQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await refreshLookup(tokenInput.trim()); } catch (e) { setLookup(null); setError((e as Error).message); }
    setBusy(false);
  };
  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !token || !reply.trim()) return;
    setBusy(true); setError("");
    const { data, error: requestError } = await supabase.functions.invoke("dialogue", { body: { action: "reply", token, body: reply } });
    if (requestError || data?.error) setError(data?.error || requestError?.message || "پیام ثبت نشد.");
    else { setReply(""); await refreshLookup(token); setNotice("پیام پیگیری شما ثبت شد."); }
    setBusy(false);
  };
  const copyToken = async () => { await navigator.clipboard.writeText(token); setCopied(true); window.setTimeout(() => setCopied(false), 1800); };

  return <main className="dialogue-page site-shell"><div className="site-frame">
    <SiteHeader compact onDonate={() => { window.location.href = "/#feed"; }} onQr={() => { window.location.href = "/#feed"; }} />
    <div className="dialogue-wrap">
      <section className="dialogue-intro"><span className="eyebrow"><MessageCircleQuestion size={15} /> پرسش، بررسی و پاسخ</span><h1>پرسشت را با <em>آرامش</em> مطرح کن</h1><p>پرسش‌ها در آغاز خصوصی‌اند. اگر با حساب واردشده سؤال کنی، پاسخ کوتاه در اعلان اولین بازدید بعدی و پاسخ کامل و منابع در صفحهٔ خصوصی خودت نمایش داده می‌شود. مهمان‌ها با کد رهگیری پاسخ را می‌بینند.</p><div className="dialogue-trust"><span><LockKeyhole size={16} /> حریم خصوصی پیش‌فرض</span><span><BookOpenText size={16} /> پاسخ مستند و بازبینی‌شده</span></div></section>
      <section className="dialogue-grid">
        <form className="dialogue-card dialogue-form" onSubmit={ask}>
          <div className="dialogue-card-heading"><span>۱</span><div><h2>طرح پرسش</h2><p>نشانی ایمیل یا اطلاعات حساس ننویس.</p></div></div>
          <label>عنوان پرسش<input required minLength={4} maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً از کجا برای مطالعه شروع کنم؟" /></label>
          <label>موضوع<select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">یک موضوع انتخاب کن</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select></label>
          <label>متن پرسش<textarea required minLength={10} maxLength={8000} rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder="موضوع را با جزئیات لازم توضیح بده…" /></label>
          <fieldset className="visibility-options"><legend>نمایش پرسش</legend><label><input type="radio" name="visibility" checked={visibility === "private"} onChange={() => { setVisibility("private"); setShareConsent(false); }} /> خصوصی بماند</label><label><input type="radio" name="visibility" checked={visibility === "public_request"} onChange={() => setVisibility("public_request")} /> درخواست انتشار عمومی پس از بررسی</label>{visibility === "public_request" && <label className="consent-check"><input type="checkbox" checked={shareConsent} onChange={(e) => setShareConsent(e.target.checked)} /> موافقم متن ویرایش‌شدهٔ پرسش، بدون نام و اطلاعات شناسایی، پس از تأیید انسانی در بخش عمومی نمایش داده شود.</label>}</fieldset>
          <p className="dialogue-private-note"><LockKeyhole size={15} /> انتشار خودکار انجام نمی‌شود. انتخاب عمومی فقط درخواست بررسی برای انتشار است.</p>
          <button className="button button-primary" type="submit" disabled={busy || (visibility === "public_request" && !shareConsent)}><Send size={16} /> {busy ? "در حال ثبت…" : "ثبت امن پرسش"}</button>
          {notice && <p className="dialogue-notice" role="status"><Check size={16} />{notice}</p>}
          {token && <div className="dialogue-token"><strong>کد پیگیری یک‌باره</strong><code dir="ltr">{token}</code><button className="button button-outline" type="button" onClick={copyToken}><Copy size={15} />{copied ? "کپی شد" : "کپی کد"}</button></div>}
          {error && <p className="dialogue-error" role="alert">{error}</p>}
        </form>
        <div className="dialogue-card tracking-card">
          <div className="dialogue-card-heading"><span>۲</span><div><h2>پیگیری خصوصی</h2><p>با کدی که پس از ثبت دریافت کردی، پیام‌هایت را ببین.</p></div></div>
          <form onSubmit={findQuestion} className="tracking-form"><label>کد پیگیری<input dir="ltr" autoComplete="off" value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="کد ۴۳ نویسه‌ای" /></label><button className="button button-outline" disabled={busy || !tokenInput.trim()}><Search size={16} /> نمایش</button></form>
          {lookup && <div className="tracked-question"><div className="tracked-status">{statusNames[lookup.question.status] || "در حال پیگیری"}</div><h3>{lookup.question.title}</h3><p>{lookup.question.body}</p>{lookup.question.published_answer && <article className="published-answer"><span>پاسخ تأییدشده</span><p>{lookup.question.published_answer}</p><QuestionSources sources={lookup.question.sources} /></article>}<div className="message-list">{lookup.messages.map((message) => <article key={message.id} className={`dialogue-message ${message.author_kind}`}><small>{message.author_kind === "staff" ? "پاسخ همکار فرهنگ‌نما" : "پیام شما"} · {new Date(message.created_at).toLocaleDateString("fa-IR")}</small>{message.answer_short && <strong className="dialogue-message-summary">{message.answer_short}</strong>}<p>{message.body}</p><QuestionSources sources={message.sources} /></article>)}</div><form className="reply-form" onSubmit={sendReply}><label>پیام تکمیلی یا پرسش بعدی<textarea rows={3} maxLength={8000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="پیام خودت را بنویس…" /></label><button className="button button-primary" disabled={busy || !reply.trim()}><Send size={15} /> ارسال پیام</button></form></div>}
          {!lookup && <p className="dialogue-empty">هنوز پرسشی برای پیگیری باز نکرده‌ای. کد پیگیری را خصوصی نگه دار؛ امکان بازیابی آن بدون کد وجود ندارد.</p>}
          <Link className="dialogue-small-link" href="/privacy">جزئیات حریم خصوصی <ArrowUpLeft size={14} /></Link>
        </div>
      </section>
      <section className="dialogue-library-feature">
        <Image src="/images/library-reader.jpg" alt="بانویی باحجاب میان قفسه‌های کتابخانه" fill sizes="(max-width: 760px) 100vw, 960px" />
        <div className="dialogue-library-copy"><span>پرسش، آغازِ کشف است</span><h2>با یک سؤال، راهی به دانستن باز کن</h2><p>پرسش‌ها را آرام و محرمانه مطرح کن؛ پاسخ‌های عمومی فقط پس از بررسی و همراه با منبع منتشر می‌شوند.</p><a className="button button-secondary" href="#faq-archive">دیدن پاسخ‌های مستند <ArrowUpLeft size={15} /></a></div>
      </section>
      <section className="faq-section" id="faq-archive"><div className="faq-heading"><div><span className="eyebrow">بانک پاسخ‌های بررسی‌شده</span><h2>پاسخ‌هایی که با <em>منبع</em> منتشر شده‌اند</h2></div><label className="faq-search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جست‌وجو در پرسش‌ها" /></label></div>
        {shownFaqs.length ? <div className="faq-list">{shownFaqs.map((faq) => <details className="faq-item" key={faq.id}><summary>{faq.question}<span>+</span></summary><p>{faq.answer}</p>{Array.isArray(faq.sources) && faq.sources.length > 0 && <div className="faq-sources"><strong>منابع:</strong>{faq.sources.map((source, i) => <span key={i}>{typeof source === "string" ? source : JSON.stringify(source)}</span>)}</div>}</details>)}</div> : <div className="faq-empty"><BookOpenText size={22} /><p>{search ? "پاسخ بررسی‌شده‌ای برای این عبارت پیدا نشد." : "هنوز پاسخ عمومیِ تأییدشده‌ای منتشر نشده است."}</p><small>پاسخ ساختگی یا تأییدنشده در این بخش نمایش داده نمی‌شود.</small></div>}
      </section>
    </div>
  </div></main>;
}
