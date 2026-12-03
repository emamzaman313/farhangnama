import type { Metadata } from "next";
import { PersonalLibrary } from "@/components/PersonalLibrary";
export const metadata: Metadata = { title: "کتابخانهٔ من | فرهنگ‌نما", description: "روایت‌های فرهنگی ذخیره‌شدهٔ حساب." };
export default function LibraryPage() { return <PersonalLibrary />; }
