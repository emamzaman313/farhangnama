import type { Metadata } from "next";
import { MemberSupportCenter } from "@/components/MemberSupportCenter";
export const metadata: Metadata = { title: "پشتیبانی و حریم خصوصی | فرهنگ‌نما", description: "تیکت‌های خصوصی و درخواست‌های حریم خصوصی حساب." };
export default function SupportCenterPage() { return <MemberSupportCenter />; }
