import type { Metadata } from "next";
import { IranFardaIdeaDetail } from "@/components/iran-farda/IranFarda";

export const metadata: Metadata = { title: "جزئیات ایده | ایرانِ فردا" };

export default async function IranFardaIdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IranFardaIdeaDetail ideaId={id} />;
}
