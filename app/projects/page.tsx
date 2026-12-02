import type { Metadata } from "next";
import ProjectsClient from "./projects-client";

export const metadata: Metadata = { title: "پروژه‌های فرهنگی | فرهنگ‌نما", description: "پروژه‌های فرهنگی، پیشرفت و راه‌های مشارکت در فرهنگ‌نما." };
export default function ProjectsPage() { return <ProjectsClient />; }
