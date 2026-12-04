import type { Metadata } from "next";
import { IranFardaHome } from "@/components/iran-farda/IranFarda";

export const metadata: Metadata = {
  title: "ایرانِ فردا | فرهنگ‌نما",
  description: "جهان مشارکتی برای تصور، طراحی و بررسی آیندهٔ ایران؛ با گفت‌وگو، شواهد و همکاری.",
};

export default function IranFardaPage() {
  return <IranFardaHome />;
}
