"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpLeft, Check, LockKeyhole, RefreshCw, Send, UserRoundCog } from "lucide-react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type Question = {
  id: string;
  title: string;
  body: string;
  category_id: string | null;
  visibility: string;
  share_consent: boolean;
  status: string;
  created_at: string;
  is_published: boolean;
  published_question: string | null;
  published_answer_short: string | null;
  published_answer: string | null;
  sources: unknown[];
};
type Responder = { user_id: string; display_name: string; role_names: string };

const labels: Record<string, string> = {
  received: "دریافت‌شده", triage: "بررسی اولیه", categorized: "موضوع‌بندی‌شده", assigned: "ارجاع‌شده",
  researching: "در حال بررسی منابع", awaiting_specialist: "در انتظار متخصص", reviewing: "بازبینی",
  answer_ready: "پاسخ آمادهٔ بازبینی", answered: "پاسخ‌داده‌شده", awaiting_user: "در انتظار پیام کاربر",
  needs_clarification: "نیازمند توضیح", reopened: "دوباره بازشده", resolved: "رسیدگی‌شده", closed: "بسته‌شده",
};

export function DialogueWorkbench() {
  const { user, role, loading } = useSession();
  const [permissionList, setPermissionList] = useState<string[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selected, setSelected] = useState<Question | null>(null);
  const [answer, setAnswer] = useState("");
  const [answerShort, setAnswerShort] = useState("");
  const [publicQuestion, setPublicQuestion] = useState("");
  const [sources, setSources] = useState("");
  const [status, setStatus] = useState("researching");
  const [publish, setPublish] = useState(false);
  const [responders, setResponders] = useState<Responder[]>([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [respondersLoading, setRespondersLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const selectedId = useRef("");

  const hasPermission = (code: string) => permissionList.some((permission) => permission.startsWith(`${code} [`));
  const canWork = role === "admin" || ["question.assign", "question.view_assigned", "question.answer_draft"].some(hasPermission);
  const canAssign = role === "admin" || hasPermission("question.assign");
  const canPublish = role === "admin" || permissionList.some((permission) => permission.startsWith("question.publish [global]"));

  useEffect(() => {
    if (!supabase || !user) { setPermissionList([]); return; }
    void supabase.rpc("get_my_role_appointments").then(({ data, error: resultError }) => {
      if (resultError) { setPermissionList([]); return; }
      const permissions = (data || []).flatMap((appointment: { permission_list: string }) => appointment.permission_list.split(", "));
      setPermissionList(permissions);
    });
  }, [user]);

  const load = useCallback(async () => {
    if (!supabase || !canWork) return;
    const { data, error: resultError } = await supabase.from("community_questions")
      .select("id,title,body,category_id,visibility,share_consent,status,created_at,is_published,published_question,published_answer_short,published_answer,sources")
      .not("status", "eq", "spam").order("created_at", { ascending: false }).limit(100);
    if (resultError) setError("بارگذاری پرسش‌ها انجام نشد. مجوز سمت یا اتصال پایگاه داده را بررسی کن.");
    else { setError(""); setQuestions((data || []) as Question[]); }
  }, [canWork]);

  useEffect(() => { void load(); }, [load]);

  const open = (question: Question) => {
    selectedId.current = question.id;
    setSelected(question);
    setPublicQuestion(question.published_question || question.title);
    setStatus(question.status);
    setPublish(false);
    setAnswer("");
    setAnswerShort("");
    setSources("");
    setResponders([]);
    setAssigneeId("");
    setMessage("");
    setError("");
    if (!supabase || !canAssign) return;
    setRespondersLoading(true);
    void supabase.rpc("get_question_responders", { p_question_id: question.id }).then(({ data, error: resultError }) => {
      if (selectedId.current === question.id) {
        if (resultError) setError("فهرست پاسخ‌گوهای مجاز بارگذاری نشد.");
        else {
          const eligible = (data || []) as Responder[];
          setResponders(eligible);
          setAssigneeId(eligible[0]?.user_id || "");
        }
      }
      if (selectedId.current === question.id) setRespondersLoading(false);
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user || !selected) return;
    const body = answer.trim();
    const short = answerShort.trim() || body.replace(/\s+/g, " ").slice(0, 180);
    const refs = sources.split("\n").map((source) => source.trim()).filter(Boolean).map((citation) => ({ citation }));
    setBusy(true); setError(""); setMessage("");

    if (body && refs.length === 0) {
      setError("برای فرستادن پاسخ، دست‌کم یک منبع ثبت کن."); setBusy(false); return;
    }
    if (!body && answerShort.trim()) {
      setError("برای ثبت پاسخ کوتاه، متن کامل پاسخ را هم بنویس."); setBusy(false); return;
    }
    if (publish && (!selected.share_consent || selected.visibility !== "public_request")) {
      setError("این پرسش اجازهٔ انتشار عمومی ندارد. رضایت روشنِ فرستنده لازم است."); setBusy(false); return;
    }
    if (publish && (!publicQuestion.trim() || short.length < 10 || body.length < 20 || refs.length === 0)) {
      setError("برای انتشار، پرسش ویرایش‌شده، پاسخ کوتاه و کامل، و دست‌کم یک منبع لازم است."); setBusy(false); return;
    }

    const { error: saveError } = await supabase.rpc("submit_question_response", {
      p_question_id: selected.id,
      p_status: status,
      p_body: body,
      p_answer_short: short,
      p_sources: refs,
      p_publish: publish,
      p_public_question: publish ? publicQuestion.trim() : null,
    });
    if (saveError) {
      console.error("Question response was not saved", saveError);
      setError("ذخیرهٔ پرونده و پاسخ انجام نشد؛ چیزی ناقص ثبت نشده است. دوباره تلاش کن.");
      setBusy(false);
      return;
    }

    setSelected({ ...selected, status });
    setMessage(body
      ? "پاسخ خصوصی، خلاصه و منابع با هم ذخیره شد؛ حساب‌دارها اعلان می‌گیرند و مهمان‌ها با کد پیگیری می‌بینند."
      : "وضعیت پرونده به‌روزرسانی شد.");
    setAnswer(""); setAnswerShort(""); setSources("");
    await load();
    setBusy(false);
  };

  const assignResponder = async () => {
    if (!supabase || !selected || !assigneeId) return;
    setBusy(true); setError(""); setMessage("");
    const { error: assignmentError } = await supabase.rpc("assign_question_responder", {
      p_question_id: selected.id,
      p_assignee_id: assigneeId,
      p_assignment_kind: "primary",
    });
    if (assignmentError) setError("ارجاع پرسش انجام نشد؛ مجوز ارجاع و سمت فعال پاسخ‌گو را بررسی کن.");
    else {
      setSelected({ ...selected, status: "assigned" }); setStatus("assigned");
      setMessage("پرسش بر اساس سمت پاسخ‌گو ارجاع شد.");
      await load();
    }
    setBusy(false);
  };

  if (loading) return <main className="workbench-shell"><p>در حال بررسی دسترسی…</p></main>;
  if (!user || !canWork) return <main className="workbench-shell"><Link href="/" className="workbench-back">بازگشت به سایت <ArrowUpLeft size={15} /></Link><h1>این بخش برای پاسخ‌گویان مجاز است</h1><p>برای پاسخ‌گویی به پرسش‌ها با حسابی که سمت فعال دارد وارد شو.</p><Link className="button button-primary" href="/login">ورود به حساب</Link></main>;

  return <main className="workbench-shell">
    <header className="workbench-header"><div><Link href="/" className="workbench-back">فرهنگ‌نما <ArrowUpLeft size={15} /></Link><h1>میز کار پرسش‌وپاسخ</h1><p>پرسش‌ها محرمانه‌اند؛ انتشار عمومی فقط با رضایت روشن، منبع و بازبینی انجام می‌شود.</p></div><button className="button button-outline" type="button" onClick={() => void load()}><RefreshCw size={15} /> تازه‌سازی</button></header>
    {error && <p className="dialogue-error" role="alert">{error}</p>}
    <div className="workbench-layout">
      <section className="workbench-queue"><h2>صف پرسش‌ها <small>{questions.length}</small></h2>{questions.length ? questions.map((question) => <button type="button" className={`workbench-row${selected?.id === question.id ? " selected" : ""}`} key={question.id} onClick={() => open(question)}><span className="workbench-row-top"><strong>{question.title}</strong><small>{labels[question.status] || question.status}</small></span><span>{new Date(question.created_at).toLocaleDateString("fa-IR")}</span>{question.share_consent && <em>درخواست بررسی برای انتشار</em>}</button>) : <div className="dialogue-empty">هنوز پرسشی ثبت نشده است.</div>}</section>
      <section className="workbench-detail">
        {selected ? <>
          <div className="workbench-question"><span className="tracked-status">{labels[selected.status] || selected.status}</span><h2>{selected.title}</h2><p>{selected.body}</p><small>{selected.visibility === "private" ? <><LockKeyhole size={13} /> خصوصی</> : "درخواست انتشار عمومی"}</small></div>
          {canAssign && <div className="question-assignment-control"><label><UserRoundCog size={15} /> ارجاع بر اساس سمت پاسخ‌گو<select aria-label="پاسخ‌گوی مقصد" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} disabled={respondersLoading || responders.length === 0}><option value="">{respondersLoading ? "در حال دریافت فهرست…" : responders.length ? "انتخاب پاسخ‌گو" : "پاسخ‌گوی مجاز فعالی پیدا نشد"}</option>{responders.map((responder) => <option key={responder.user_id} value={responder.user_id}>{responder.display_name} · {responder.role_names}</option>)}</select></label><button className="button button-outline" type="button" disabled={busy || respondersLoading || !assigneeId} onClick={() => void assignResponder()}>ارجاع پرسش</button></div>}
          <form onSubmit={submit} className="workbench-form">
            <label>وضعیت پرونده<select value={status} onChange={(event) => setStatus(event.target.value)}>{Object.entries(labels).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
            <label>پاسخ کوتاه برای اعلان<textarea rows={2} maxLength={1200} value={answerShort} onChange={(event) => setAnswerShort(event.target.value)} placeholder="خلاصهٔ روشن پاسخ؛ اگر خالی بماند از متن کامل ساخته می‌شود…" /></label>
            <label>پاسخ کامل به پرسش‌کننده<textarea rows={5} maxLength={8000} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="پاسخ مستند و قابل‌فهم را بنویس…" /></label>
            <label>منابع پاسخ (هر منبع در یک خط)<textarea rows={3} value={sources} onChange={(event) => setSources(event.target.value)} placeholder="عنوان منبع یا پیوند معتبر" /></label>
            {canPublish && <><label className="publish-switch"><input type="checkbox" checked={publish} onChange={(event) => setPublish(event.target.checked)} /> انتشار عمومیِ همین پاسخِ منبع‌دار</label>{publish && <div className="publish-fields"><p>با انتشار، پاسخ کوتاه، متن کامل و منابع عمومی می‌شوند؛ رضایت ثبت‌شدهٔ فرستنده لازم است.</p><label>متن پاک‌سازی‌شدهٔ پرسش<input value={publicQuestion} onChange={(event) => setPublicQuestion(event.target.value)} /></label></div>}</>}
            <button className="button button-primary" disabled={busy}><Send size={15} /> {busy ? "در حال ذخیره…" : "ذخیرهٔ تغییرات"}</button>
            {message && <p className="dialogue-notice"><Check size={15} />{message}</p>}
          </form>
        </> : <div className="dialogue-empty">برای دیدن جزئیات، یک پرسش را از صف انتخاب کن.</div>}
      </section>
    </div>
  </main>;
}
