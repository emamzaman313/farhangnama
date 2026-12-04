import type { Metadata } from "next";
import { IranFardaAdmin } from "@/components/iran-farda/IranFarda";

export const metadata: Metadata = { title: "بازبینی ایده‌ها | ایرانِ فردا" };

export default function IranFardaAdminPage() {
  return <IranFardaAdmin />;
}
