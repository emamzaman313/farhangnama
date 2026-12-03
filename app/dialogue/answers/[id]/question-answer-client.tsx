"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpLeft, BookOpenText, LockKeyhole } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { QuestionSources } from "@/components/QuestionSources";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type PrivateAnswer = { id: string; body: string; answer_short: string; sources: unknown[]; created_at: string };
type Question = { id: string; title: string; status: string };

export default function QuestionAnswerClient({ questionId }: { questionId: string }) {
  const { user, loading } = useSession();
  const [question, setQuestion] = useState<Question | null>(null);
  const [answers, setAnswers] = useState<PrivateAnswer[]>([]);
  const [waiting, setWaiting] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user || !supabase || !/^[0-9a-f-]{36}$/i.test(questionId)) { setWaiting(false); setFailed(true); return; }
    let active = true;
    void (async () => {
      const { data: questionData, error: questionError } = await supabase.from("community_questions")
        .select("id,title,status").eq("id", questionId).maybeSingle();
      if (questionError || !questionData) { if (active) { setFailed(true); setWaiting(false); } return; }
      const { data: answerData, error: answerError } = await supabase.from("question_messages")
        .select("id,body,answer_short,sources,created_at")
        .eq("question_id", questionId).eq("author_kind", "staff").eq("is_internal", false)
        .order("created_at", { ascending: true });
      if (!active) return;
      if (answerError) setFailed(true);
      else { setQuestion(questionData as Question); setAnswers((answerData || []) as PrivateAnswer[]); }
      setWaiting(false);
    })();
    return () => { active = false; };
  }, [loading, questionId, user?.id]);

  return <main className="dialogue-page site-shell"><div className="site-frame">
    <SiteHeader compact onDonate={() => { window.location.href = "/#feed"; }} onQr={() => { window.location.href = "/#feed"; }} />
    <div className="dialogue-wrap private-answer-wrap">
      <header className="dialogue-intro"><span className="eyebrow"><LockKeyhole size={15} /> پاسخ خصوصی</span><h1>پاسخ پرسش شما</h1><p>این صفحه فقط برای حسابی باز می‌شود که پرسش را ثبت کرده است.</p></header>
      {waiting ? <div className="dialogue-card dialogue-empty">در حال دریافت پاسخ…</div>
        : failed || !question ? <section className="dialogue-card private-answer-card"><div className="dialogue-empty">این پاسخ پیدا نشد یا به حساب دیگری تعلق دارد. اگر پرسش را مهمان ثبت کرده‌ای، آن را با کد رهگیری در بخش پرسش‌وپاسخ ببین.</div><Link className="button button-outline" href="/dialogue">رفتن به پرسش‌وپاسخ <ArrowUpLeft size={15} /></Link></section>
        : <section className="dialogue-card private-answer-card"><div className="private-answer-question"><span className="tracked-status"><BookOpenText size={13} /> {question.status === "answered" || question.status === "resolved" ? "پاسخ داده شد" : "پروندهٔ پرسش"}</span><h2>{question.title}</h2></div>
          {answers.length ? answers.map((answer) => <article className="private-answer-item" key={answer.id}><small>{new Date(answer.created_at).toLocaleDateString("fa-IR")} · پاسخ‌گوی فرهنگ‌نما</small>{answer.answer_short && <p className="private-answer-summary">{answer.answer_short}</p>}<p className="private-answer-body">{answer.body}</p><QuestionSources sources={answer.sources} /></article>) : <div className="dialogue-empty">هنوز پاسخی برای نمایش ثبت نشده است.</div>}
          <Link className="dialogue-small-link" href="/dialogue">بازگشت به پرسش‌وپاسخ <ArrowUpLeft size={14} /></Link>
        </section>}
    </div>
  </div></main>;
}
