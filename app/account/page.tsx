import type { Metadata } from "next";
import { AccountDashboard } from "@/components/AccountDashboard";
export const metadata: Metadata = { title: "خانهٔ همراه | فرهنگ‌نما", description: "داشبورد شخصی مشارکت‌ها و فعالیت‌های فرهنگ‌نما." };
export default function AccountPage() { return <AccountDashboard />; }
