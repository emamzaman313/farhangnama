import type { Metadata } from "next";
import { IranFardaIdeas } from "@/components/iran-farda/IranFarda";

export const metadata: Metadata = { title: "ایده‌های ایرانِ فردا | فرهنگ‌نما" };

export default function IranFardaIdeasPage() {
  return <IranFardaIdeas />;
}
