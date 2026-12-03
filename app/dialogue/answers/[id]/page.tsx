import type { Metadata } from "next";
import QuestionAnswerClient from "./question-answer-client";

export const metadata: Metadata = {
  title: "پاسخ خصوصی پرسش شما | فرهنگ‌نما",
  description: "پاسخ کامل و منابع پرسش شما در فرهنگ‌نما.",
};

export default async function QuestionAnswerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuestionAnswerClient questionId={id} />;
}
