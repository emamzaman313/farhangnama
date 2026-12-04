import type { Metadata } from "next";
import { AdminActivityCenter } from "@/components/AdminActivityCenter";

export const metadata: Metadata = {
  title: "مرکز نظارت زنده | فرهنگ‌نما",
  description: "جریان زندهٔ رویدادها و صف پیگیری فرهنگ‌نما"
};

export default function AdminActivityPage() {
  return <AdminActivityCenter />;
}
