import type { Metadata } from "next";
import { SupportCenter } from "@/components/SupportCenter";

export const metadata: Metadata = { title: "پشتیبانی خصوصی | فرهنگ‌نما", description: "ثبت و پیگیری خصوصی درخواست پشتیبانی فرهنگ‌نما." };
export default function SupportPage() { return <SupportCenter />; }
