"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpLeft, Check, LockKeyhole, RefreshCw, Send } from "lucide-react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type Question = { id: string; title: string; body: string; category_id: string | null; visibility: string; share_consent: boolean; status: string; created_at: string; is_published: boolean; published_question: string | null; published_answer_short: string | null; published_answer: string | null; sources: unknown[] };
const labels: Record<string, string> = { received: "دریافت‌شده", triage: "بررسی اولیه", categorized: "موضوع‌بندی‌شده", assigned: "ارجاع‌شده", researching: "در حال بررسی منابع", awaiting_specialist: "در انتظار متخصص", reviewing: "بازبینی", answer_ready: "پاسخ آمادهٔ بازبینی", answered: "پاسخ‌داده‌شده", awaiting_user: "در انتظار پیام کاربر", needs_clarification: "نیازمند توضیح", reopened: "دوباره بازشده", resolved: "رسیدگی‌شده", closed: "بسته‌شده" };

export function DialogueWorkbench() {
  const { user, role, loading } = useSession();
  const [permissionList, setPermissionList] = useState<string[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selected, setSelected] = useState<Question | null>(null);
  const [answer, setAnswer] = useState("");
  const [publicQuestion, setPublicQuestion] = useState("");
  const [shortAnswer, setShortAnswer] = useState("");
  const [longAnswer, setLongAnswer] = useState("");
  const [sources, setSources] = useState("");
  const [status, setStatus] = useState("researching");
  const [publish, setPublish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const canWork = role === "admin" || permissionList.some((permission) => ["question.assign", "question.view_assigned", "question.answer_draft", "question.publish"].includes(permission.split(" ")[0]));
  const canPublish = role === "admin" || permissionList.some((permission) => permission.startsWith("question.publish "));

  useEffect(() => {
    if (!supabase || !user) { setPermissionList([]); return; }
    void supabase.rpc("get_my_role_appointments").then(({ data }) => {
      const permissions = (data || []).flatMap((appointment: { permission_list: string }) => appointment.permission_list.split(", "));
      setPermissionList(permissions);
    });
  }, [user]);

  const load = useCallback(async () => {
    if (!supabase || !canWork) return;
    const { data, error: resultError } = await supabase.from("community_questions")
      .select("id,title,body,category_id,visibility,share_consent,status,created_at,is_published,published_question,published_answer_short,published_answer,sources")
      .not("status", "eq", "spam").order("created_at", { ascending: false }).limit(100);
    if (resultError) setError("بارگذاری پرسش‌ها انجام نشد. دسترسی مدیر یا اتصال پایگاه داده را بررسی کن.");
    else setQuestions((data || []) as Question[]);
  }, [canWork]);

  useEffect(() => { void load(); }, [load]);
  const open = (question: Question) => {
    setSelected(question); setPublicQuestion(question.published_question || question.title); setStatus(question.status);
    setPublish(question.is_published); setAnswer(""); setShortAnswer(question.published_answer_short || ""); setLongAnswer(question.published_answer || "");
    setSources((question.sources || []).map((source) => typeof source === "string" ? source : (source as { citation?: string }).citation || JSON.stringify(source)).join("\n")); setMessage(""); setError("");
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user || !selected) return;
    setBusy(true); setError(""); setMessage("");
    const refs = sources.split("\n").map((source) => source.trim()).filter(Boolean).map((citation) => ({ citation }));
    if (publish && (!selected.share_consent || selected.visibility !== "public_request")) {
      setError("این پرسش اجازهٔ انتشار عمومی ندارد. رضایت روشنِ فرستنده لازم است."); setBusy(false); return;
    }
    if (publish && (!publicQuestion.trim() || shortAnswer.trim().length < 10 || longAnswer.trim().length < 20 || refs.length === 0)) {
      setError("برای انتشار، متن پاک‌سازی‌شده، پاسخ کوتاه و کامل، و دست‌کم یک منبع لازم است."); setBusy(false); return;
    }
    const { error: updateError } = await supabase.from("community_questions").update({
      status, sources: refs,
      ...(publish ? { is_published: true, published_question: publicQuestion.trim(), published_answer_short: shortAnswer.trim(), published_answer: longAnswer.trim(), reviewer_id: user.id, reviewed_at: new Date().toISOString(), published_at: new Date().toISOString(), resolved_at: new Date().toISOString() } : {}),
    }).eq("id", selected.id);
    if (updateError) { setError("به‌روزرسانی پرونده انجام نشد."); setBusy(false); return; }
    if (answer.trim()) {
      const { error: replyError } = await supabase.from("question_messages").insert({ question_id: selected.id, author_kind: "staff", author_id: user.id, body: answer.trim(), is_internal: false });
      if (replyError) setError("وضعیت ذخیره شد؛ اما ارسال پاسخ برای فرستنده انجام نشد.");
    }
    setMessage(publish ? "پاسخ منبع‌دار پس از تأیید شما عمومی شد." : "پرونده به‌روزرسانی شد.");
    setBusy(false); await load();
  };
  const assignToMe = async () => {
    if (!supabase || !user || !selected) return;
    setClaiming(true); setError("");
    const { error: assignmentError } = await supabase.from("question_assignments").insert({ question_id: selected.id, assigned_to: user.id, assigned_by: user.id, assignment_kind: "primary" });
    if (assignmentError?.code === "23505") setMessage("این پرسش قبلاً به شما ارجاع شده است.");
    else if (assignmentError) setError("ارجاع پرسش انجام نشد. مجوز تخصیص را بررسی کن.");
    else {
      await supabase.from("community_questions").update({ status: "assigned" }).eq("id", selected.id);
      setSelected({ ...selected, status: "assigned" }); setStatus("assigned"); setMessage("پرسش به شما ارجاع شد."); await load();
    }
    setClaiming(false);
  };

  if (loading) return <main className="workbench-shell"><p>در حال بررسی دسترسی…</p></main>;
  if (!user || !canWork) return <main className="workbench-shell"><Link href="/" className="workbench-back">بازگشت به سایت <ArrowUpLeft size={15} /></Link><h1>این بخش برای پاسخ‌گویان مجاز است</h1><p>برای پاسخ‌گویی به پرسش‌ها با حسابی که سمت فعال دارد وارد شو.</p><Link className="button button-primary" href="/login">ورود به حساب</Link></main>;

  return <main className="workbench-shell"><header className="workbench-header"><div><Link href="/" className="workbench-back">فرهنگ‌نما <ArrowUpLeft size={15} /></Link><h1>میز کار پرسش‌وپاسخ</h1><p>پرسش‌ها محرمانه‌اند؛ انتشار عمومی فقط با رضایت روشن، منبع و بازبینی انجام می‌شود.</p></div><button className="button button-outline" onClick={() => void load()}><RefreshCw size={15} /> تازه‌سازی</button></header>
    {error && <p className="dialogue-error" role="alert">{error}</p>}
    <div className="workbench-layout"><section className="workbench-queue"><h2>صف پرسش‌ها <small>{questions.length}</small></h2>{questions.length ? questions.map((question) => <button type="button" className={`workbench-row${selected?.id === question.id ? " selected" : ""}`} key={question.id} onClick={() => open(question)}><span className="workbench-row-top"><strong>{question.title}</strong><small>{labels[question.status] || question.status}</small></span><span>{new Date(question.created_at).toLocaleDateString("fa-IR")}</span>{question.share_consent && <em>درخواست بررسی برای انتشار</em>}</button>) : <div className="dialogue-empty">هنوز پرسشی ثبت نشده است.</div>}</section>
      <section className="workbench-detail">{selected ? <><div className="workbench-question"><span className="tracked-status">{labels[selected.status] || selected.status}</span><h2>{selected.title}</h2><p>{selected.body}</p><small>{selected.visibility === "private" ? <><LockKeyhole size={13} /> خصوصی</> : "درخواست انتشار عمومی"}</small>{(role === "admin" || permissionList.some((permission) => permission.startsWith("question.assign "))) && <button className="button button-outline" disabled={claiming} onClick={() => void assignToMe()}>{claiming ? "در حال ارجاع…" : "ارجاع به من"}</button>}</div><form onSubmit={submit} className="workbench-form"><label>وضعیت پرونده<select value={status} onChange={(e) => setStatus(e.target.value)}>{Object.entries(labels).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label><label>پاسخ خصوصی به فرستنده<textarea rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="این پیام به فرستنده می‌رسد و در سایت عمومی نمایش داده نمی‌شود…" /></label>{canPublish && <><label className="publish-switch"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> انتشار پاسخ عمومیِ منبع‌دار</label>{publish && <div className="publish-fields"><p>فقط با رضایت ثبت‌شدهٔ فرستنده قابل انتشار است.</p><label>متن پاک‌سازی‌شدهٔ پرسش<input value={publicQuestion} onChange={(e) => setPublicQuestion(e.target.value)} /></label><label>پاسخ کوتاه<textarea rows={2} value={shortAnswer} onChange={(e) => setShortAnswer(e.target.value)} /></label><label>پاسخ کامل<textarea rows={5} value={longAnswer} onChange={(e) => setLongAnswer(e.target.value)} /></label><label>منابع (هر منبع در یک خط)<textarea rows={3} value={sources} onChange={(e) => setSources(e.target.value)} placeholder="عنوان، نویسنده یا پیوند معتبر" /></label></div>}</>}<button className="button button-primary" disabled={busy}><Send size={15} /> {busy ? "در حال ذخیره…" : "ذخیرهٔ تغییرات"}</button>{message && <p className="dialogue-notice"><Check size={15} />{message}</p>}</form></> : <div className="dialogue-empty">برای دیدن جزئیات، یک پرسش را از صف انتخاب کن.</div>}</section>
    </div>
  </main>;
}
