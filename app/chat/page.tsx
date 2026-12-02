import type { Metadata } from "next";
import { LiveChat } from "@/components/LiveChat";

export const metadata: Metadata = { title: "گفت‌وگوی زنده | فرهنگ‌نما", description: "گفت‌وگو با پاسخ‌گوی انسانیِ حاضر در فرهنگ‌نما، هنگام فعال بودن شیفت." };
export default function LiveChatPage() { return <LiveChat />; }
