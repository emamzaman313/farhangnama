import type { Metadata } from "next";
import { ParticipationWorkspace } from "@/components/ParticipationWorkspace";
export const metadata: Metadata = { title: "مشارکت و وظایف | فرهنگ‌نما", description: "پیگیری پروژه‌ها و وظایف فرهنگی حساب." };
export default function MyWorkPage() { return <ParticipationWorkspace />; }
