import type { Metadata } from "next";
import DialogueClient from "./DialogueClient";

export const metadata: Metadata = {
  title: "پرسش و پاسخ | فرهنگ‌نما",
  description: "پرسش محرمانه‌ات را مطرح کن، با کد پیگیری دنبال کن و پاسخ‌های بررسی‌شده را بخوان.",
};

export default function DialoguePage() { return <DialogueClient />; }
