import type { Metadata } from "next";
import { IranFardaIdeaForm } from "@/components/iran-farda/IranFarda";

export const metadata: Metadata = { title: "ثبت ایده | ایرانِ فردا" };

export default function IranFardaNewIdeaPage() {
  return <IranFardaIdeaForm />;
}
