import type { Metadata } from "next";
import { DialogueWorkbench } from "@/components/DialogueWorkbench";

export const metadata: Metadata = { title: "میز کار پرسش‌وپاسخ | فرهنگ‌نما" };

export default function AdminDialoguePage() { return <DialogueWorkbench />; }
