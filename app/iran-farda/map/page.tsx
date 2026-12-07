import type { Metadata } from "next";
import { IranFardaMapWorkspace } from "@/components/iran-farda/IranFarda";

export const metadata: Metadata = { title: "نقشهٔ آرزوهای ایران | ایرانِ فردا" };

export default async function IranFardaMapPage({ searchParams }: { searchParams: Promise<{ province?: string }> }) {
  const params = await searchParams;
  return <IranFardaMapWorkspace initialProvince={params.province || ""} />;
}
