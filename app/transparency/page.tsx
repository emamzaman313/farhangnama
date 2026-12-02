import type { Metadata } from "next";
import { FinanceTransparency } from "@/components/FinanceTransparency";

export const metadata: Metadata = { title: "شفافیت کمک‌ها | فرهنگ‌نما", description: "گزارش تجمیعی کمک‌های مالی تأییدشده و هزینه‌های ثبت‌شدهٔ فرهنگ‌نما." };
export default function TransparencyPage() { return <FinanceTransparency />; }
