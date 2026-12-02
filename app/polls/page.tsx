import type { Metadata } from "next";
import PollsClient from "./polls-client";
export const metadata: Metadata = { title: "نظرسنجی‌ها | فرهنگ‌نما", description: "در نظرسنجی‌های تأییدشدهٔ فرهنگ‌نما شرکت کن و نتایج واقعی را ببین." };
export default function PollsPage() { return <PollsClient />; }
