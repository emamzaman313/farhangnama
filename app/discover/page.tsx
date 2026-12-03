import type { Metadata } from "next";
import DiscoverClient from "./discover-client";

export const metadata: Metadata = {
  title: "جست‌وجوی فرهنگ‌نما",
  description: "روایت‌های فرهنگی، پروژه‌ها و نظرسنجی‌های فعال فرهنگ‌نما را یکجا پیدا کن.",
  alternates: { canonical: "/discover" },
};

export default function DiscoverPage() { return <DiscoverClient />; }
