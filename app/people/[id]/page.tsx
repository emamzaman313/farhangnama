import type { Metadata } from "next";
import { PublicMemberProfile } from "@/components/PublicMemberProfile";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "رزومهٔ فرهنگی عضو | فرهنگ‌نما", description: "بیوگرافی عمومی و آثار منتشرشدهٔ اعضای فرهنگ‌نما." };
export default async function PublicMemberPage({ params }: Props) { const { id } = await params; return <PublicMemberProfile profileId={id} />; }
