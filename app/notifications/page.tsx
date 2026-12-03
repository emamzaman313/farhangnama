import type { Metadata } from "next";
import { NotificationCenter } from "@/components/NotificationCenter";
export const metadata: Metadata = { title: "مرکز اعلان‌ها | فرهنگ‌نما", description: "پیام‌ها و تنظیمات اعلان حساب فرهنگ‌نما." };
export default function NotificationsPage() { return <NotificationCenter />; }
