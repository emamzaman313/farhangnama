import type { Metadata } from "next";
import { ContentStudio } from "@/components/ContentStudio";
export const metadata: Metadata = { title: "کارگاه محتوا | فرهنگ‌نما", description: "ساخت، نسخه‌گذاری و ارسال محتوای فرهنگی برای بررسی." };
export default function StudioPage() { return <ContentStudio />; }
