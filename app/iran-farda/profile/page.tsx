import type { Metadata } from "next";
import { IranFardaProfile } from "@/components/iran-farda/IranFarda";

export const metadata: Metadata = { title: "ایده‌های من | ایرانِ فردا" };

export default function IranFardaProfilePage() {
  return <IranFardaProfile />;
}
