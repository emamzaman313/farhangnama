"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpLeft, Check, Plus, RefreshCw, Trash2, Vote } from "lucide-react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type PollRow = { id: string; title: string; purpose: string; status: string; created_by: string; show_results: boolean; ends_at: string | null };
type QuestionType = "single" | "multiple" | "scale" | "short_text" | "long_text" | "ranking";
type QuestionDraft = { key: string; prompt: string; type: QuestionType; required: boolean; options: string; min: number; max: number };
const typeNames: Record<QuestionType, string> = { single: "گزینه‌ای · یک انتخاب", multiple: "چندگزینه‌ای", scale: "طیف امتیاز", short_text: "پاسخ کوتاه", long_text: "پاسخ بلند", ranking: "رتبه‌بندی گزینه‌ها" };
const statusNames: Record<string, string> = { draft: "پیش‌نویس", pending_review: "در انتظار بازبینی", approved: "تأییدشده", active: "فعال", closed: "بسته", archived: "بایگانی", rejected: "ردشده" };
const newQuestion = (): QuestionDraft => ({ key: crypto.randomUUID(), prompt: "", type: "single", required: true, options: "", min: 1, max: 5 });

export default function AdminPollsPage() {
  const { user, role, loading } = useSession();
  const [polls, setPolls] = useState<PollRow[]>([]);
  const [isSiteOwner, setIsSiteOwner] = useState(false);
  const [ownerCheckReady, setOwnerCheckReady] = useState(false);
  const [title, setTitle] = useState(""); const [purpose, setPurpose] = useState(""); const [methodology, setMethodology] = useState(""); const [audience, setAudience] = useState("بازدیدکنندگان فرهنگ‌نما"); const [limitations, setLimitations] = useState("نتایج فقط نظر شرکت‌کنندگان این نظرسنجی است و نمایندهٔ کل جامعه نیست.");
  const [questions, setQuestions] = useState<QuestionDraft[]>([newQuestion()]); const [showResults, setShowResults] = useState(true); const [endDate, setEndDate] = useState("");
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(""); const [error, setError] = useState("");
  const load = useCallback(async () => { if (!supabase || role !== "admin") return; const { data, error: resultError } = await supabase.from("polls").select("id,title,purpose,status,created_by,show_results,ends_at").order("created_at", { ascending: false }); if (resultError) setError("بارگذاری نظرسنجی‌ها انجام نشد."); else setPolls((data || []) as PollRow[]); }, [role]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    let alive = true;
    if (!supabase || !user) { setIsSiteOwner(false); setOwnerCheckReady(true); return () => { alive = false; }; }
    setOwnerCheckReady(false);
    void supabase.rpc("is_site_superadmin").then(({ data, error: ownerError }) => {
      if (alive) { setIsSiteOwner(!ownerError && data === true); setOwnerCheckReady(true); }
    });
    return () => { alive = false; };
  }, [user]);
  const updateQuestion = (key: string, patch: Partial<QuestionDraft>) => setQuestions((current) => current.map((question) => question.key === key ? { ...question, ...patch } : question));

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user) return;
    if (!questions.length || questions.some((question) => question.prompt.trim().length < 3)) { setError("هر سؤال باید دست‌کم ۳ نویسه داشته باشد."); return; }
    const prepared = questions.map((question) => ({ ...question, labels: question.options.split("\n").map((label) => label.trim()).filter(Boolean) }));
    if (prepared.some((question) => ["single", "multiple", "ranking"].includes(question.type) && question.labels.length < 2)) { setError("هر سؤال گزینه‌ای یا رتبه‌بندی دست‌کم دو گزینه لازم دارد."); return; }
    if (prepared.some((question) => question.type === "scale" && (!Number.isInteger(question.min) || !Number.isInteger(question.max) || question.max <= question.min || question.max - question.min > 20))) { setError("بازهٔ طیف باید صحیح و حداکثر ۲۰ فاصله داشته باشد."); return; }
    if (endDate && new Date(endDate).getTime() <= Date.now()) { setError("زمان پایان باید در آینده باشد."); return; }
    setBusy(true); setError(""); setNotice("");
    const { data: poll, error: pollError } = await supabase.from("polls").insert({ title: title.trim(), purpose: purpose.trim(), methodology: methodology.trim(), audience: audience.trim(), limitations: limitations.trim(), department_id: "community", status: "draft", anonymous: true, show_results: showResults, starts_at: new Date().toISOString(), ends_at: endDate ? new Date(endDate).toISOString() : null, created_by: user.id }).select("id").single();
    if (pollError || !poll) { setError("ساخت نظرسنجی انجام نشد."); setBusy(false); return; }
    for (let index = 0; index < prepared.length; index += 1) {
      const question = prepared[index];
      const settings = question.type === "scale" ? { min: question.min, max: question.max } : {};
      const { data: savedQuestion, error: questionError } = await supabase.from("poll_questions").insert({ poll_id: poll.id, prompt: question.prompt.trim(), question_type: question.type, sort_order: index + 1, required: question.required, settings }).select("id").single();
      if (questionError || !savedQuestion) { setError(`پیش‌نویس ذخیره شد اما سؤال ${index + 1} ثبت نشد؛ آن را از صف پیش‌نویس بررسی کن.`); setBusy(false); await load(); return; }
      if (question.labels.length) {
        const { error: optionError } = await supabase.from("poll_options").insert(question.labels.map((label, sort_order) => ({ question_id: savedQuestion.id, label, sort_order: sort_order + 1 })));
        if (optionError) { setError(`پیش‌نویس ذخیره شد اما گزینه‌های سؤال ${index + 1} ثبت نشدند.`); setBusy(false); await load(); return; }
      }
    }
    const { error: submitError } = await supabase.from("polls").update(
      isSiteOwner
        ? { status: "active", approved_by: user.id, approved_at: new Date().toISOString() }
        : { status: "pending_review" }
    ).eq("id", poll.id);
    if (submitError) setError("نظرسنجی ذخیره شد اما انتشار انجام نشد: " + submitError.message);
    else setNotice(isSiteOwner
      ? "نظرسنجی شما بدون نیاز به تأیید شخص دیگر منتشر شد."
      : "نظرسنجی برای بازبینی مستقل ارسال شد.");
    setTitle(""); setPurpose(""); setQuestions([newQuestion()]); setEndDate(""); setBusy(false); await load();
  };

  const updateStatus = async (poll: PollRow, status: string) => {
    if (!supabase || !user) return; setBusy(true); setError(""); setNotice("");
    const values = status === "active" ? { status, approved_by: user.id, approved_at: new Date().toISOString() } : { status };
    const { error: updateError } = await supabase.from("polls").update(values).eq("id", poll.id);
    if (updateError) setError("این تغییر به تأییدکننده‌ای جدا از سازندهٔ نظرسنجی نیاز دارد یا دسترسی کافی وجود ندارد.");
    else { setNotice(status === "active" ? "نظرسنجی تأیید و منتشر شد." : status === "rejected" ? "نظرسنجی رد شد." : "نظرسنجی بسته شد."); await load(); }
    setBusy(false);
  };

  if (loading) return <main className="workbench-shell">در حال بارگذاری…</main>;
  if (!user || role !== "admin") return <main className="workbench-shell"><h1>این بخش برای مدیران است</h1><Link href="/login" className="button button-primary">ورود به حساب</Link></main>;
  return <main className="workbench-shell"><header className="workbench-header"><div><Link href="/admin" className="workbench-back">اتاق فرمان <ArrowUpLeft size={15}/></Link><h1>مدیریت نظرسنجی</h1><p>ساختار سؤال‌ها، روش، جامعهٔ هدف و محدودیت‌ها پیش از انتشار مشخص می‌شود.</p></div><button className="button button-outline" type="button" onClick={() => void load()}><RefreshCw size={15}/> تازه‌سازی</button></header>
    {(error || notice) && <p className={error ? "dialogue-error" : "dialogue-notice"} role={error ? "alert" : "status"}>{error || notice}</p>}
    <div className="workbench-layout"><form className="dialogue-card workbench-form poll-admin-form" onSubmit={(event) => void create(event)}><h2><Plus size={16}/> نظرسنجی تازه</h2><label>عنوان<input required maxLength={240} value={title} onChange={(event)=>setTitle(event.target.value)}/></label><label>هدف و توضیح<textarea required rows={2} maxLength={1200} value={purpose} onChange={(event)=>setPurpose(event.target.value)}/></label><label>روش اجرا<input value={methodology} maxLength={600} onChange={(event)=>setMethodology(event.target.value)}/></label><label>جامعهٔ هدف<input required value={audience} maxLength={500} onChange={(event)=>setAudience(event.target.value)}/></label><label>محدودیت‌ها<textarea required rows={2} maxLength={1000} value={limitations} onChange={(event)=>setLimitations(event.target.value)}/></label>
      <div className="poll-question-drafts">{questions.map((question, index)=><fieldset className="poll-question-draft" key={question.key}><legend>پرسش {index + 1}</legend><label>متن پرسش<input required minLength={3} maxLength={1000} value={question.prompt} onChange={(event)=>updateQuestion(question.key,{prompt:event.target.value})}/></label><label>نوع پاسخ<select value={question.type} onChange={(event)=>updateQuestion(question.key,{type:event.target.value as QuestionType})}>{Object.entries(typeNames).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>{["single","multiple","ranking"].includes(question.type)&&<label>گزینه‌ها (هر گزینه در یک خط)<textarea required rows={4} value={question.options} onChange={(event)=>updateQuestion(question.key,{options:event.target.value})}/></label>}{question.type==="scale"&&<div className="poll-scale-settings"><label>کمترین امتیاز<input type="number" value={question.min} onChange={(event)=>updateQuestion(question.key,{min:Number(event.target.value)})}/></label><label>بیشترین امتیاز<input type="number" value={question.max} onChange={(event)=>updateQuestion(question.key,{max:Number(event.target.value)})}/></label></div>}<label className="publish-switch"><input type="checkbox" checked={question.required} onChange={(event)=>updateQuestion(question.key,{required:event.target.checked})}/> پاسخ ضروری</label>{questions.length>1&&<button className="button button-outline" type="button" onClick={()=>setQuestions((current)=>current.filter((item)=>item.key!==question.key))}><Trash2 size={14}/> حذف سؤال</button>}</fieldset>)}<button className="button button-outline" type="button" onClick={()=>setQuestions((current)=>[...current,newQuestion()])}><Plus size={14}/> افزودن سؤال دیگر</button></div>
      <label>زمان پایان اختیاری<input type="datetime-local" value={endDate} onChange={(event)=>setEndDate(event.target.value)}/></label><label className="publish-switch"><input type="checkbox" checked={showResults} onChange={(event)=>setShowResults(event.target.checked)}/> نمایش نتایج تجمیعی به شرکت‌کنندگان</label><button className="button button-primary" disabled={busy || !ownerCheckReady}><Vote size={15}/>{busy?"در حال ذخیره…":!ownerCheckReady?"در حال بررسی دسترسی…":isSiteOwner?"انتشار مستقیم نظرسنجی":"ارسال برای بازبینی مستقل"}</button></form>
      <section className="workbench-queue"><h2>نظرسنجی‌ها <small>{polls.length}</small></h2>{polls.map((poll)=><article className="project-admin-row" key={poll.id}><h3>{poll.title}</h3><p>{poll.purpose}</p><small>{statusNames[poll.status]||poll.status} · {poll.show_results?"نمایش نتایج فعال":"نتایج خصوصی"}{poll.ends_at?` · پایان ${new Date(poll.ends_at).toLocaleDateString("fa-IR")}`:""}</small><div className="appointment-actions">{poll.status==="pending_review"&&<button className="button button-primary" type="button" disabled={busy} onClick={()=>void updateStatus(poll,"active")}><Check size={14}/> تأیید و انتشار</button>}{poll.status==="active"&&<button className="button button-outline" type="button" disabled={busy} onClick={()=>void updateStatus(poll,"closed")}>بستن نظرسنجی</button>}<Link className="button button-outline" href="/polls">صفحهٔ عمومی <ArrowUpLeft size={14}/></Link></div></article>)}</section></div></main>;
}
