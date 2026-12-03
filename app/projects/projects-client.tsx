"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpLeft, CalendarDays, HandHeart } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type Project = { id: string; slug: string; title: string; summary: string; goal: string; description: string; starts_at: string | null; ends_at: string | null; cover_url: string | null; cover_alt: string; status: string };
export default function ProjectsClient() {
  const { user } = useSession();
  const [projects, setProjects] = useState<Project[]>([]);
  const [joined, setJoined] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!supabase) return;
    const [{ data, error: loadError }, memberResult] = await Promise.all([
      supabase.from("cultural_projects").select("id,slug,title,summary,goal,description,starts_at,ends_at,cover_url,cover_alt,status").in("status", ["active", "completed"]).order("starts_at", { ascending: false }),
      user ? supabase.from("project_members").select("project_id").eq("user_id", user.id) : Promise.resolve({ data: [], error: null }),
    ]);
    if (loadError) setError("پروژه‌ها فعلاً بارگذاری نشدند."); else setProjects((data || []) as Project[]);
    setJoined((memberResult.data || []).map((row: { project_id: string }) => row.project_id));
  }, [user]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!projects.length) return;
    const projectId = new URLSearchParams(window.location.search).get("project");
    if (!projectId) return;
    const timer = window.setTimeout(() => document.getElementById(`project-${projectId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
    return () => window.clearTimeout(timer);
  }, [projects]);
  const request = async (project: Project) => {
    if (!user) { window.location.href = "/login?mode=signup"; return; }
    if (!supabase) return;
    setBusy(project.id); setMessage(""); setError("");
    const { error: insertError } = await supabase.from("project_members").insert({ project_id: project.id, user_id: user.id });
    if (insertError?.code === "23505") setMessage("درخواست مشارکت قبلاً ثبت شده است.");
    else if (insertError) setError("ثبت درخواست انجام نشد.");
    else { setJoined((items) => [...items, project.id]); setMessage("درخواست مشارکت ثبت شد و باید توسط مدیر پروژه بررسی شود."); }
    setBusy("");
  };
  return <main className="projects-page site-shell"><div className="site-frame"><SiteHeader compact onDonate={() => { window.location.href = "/#feed"; }} onQr={() => { window.location.href = "/#feed"; }} />
    <section className="projects-intro"><span>کار فرهنگی، قدم‌به‌قدم</span><h1>پروژه‌های فرهنگ‌نما</h1><p>پروژه‌هایی که مدیر مسئول آن‌ها را تأیید و فعال کرده است در این صفحه دیده می‌شوند. آمار یا نتیجه‌ای تا زمانی که ثبت و بررسی نشده باشد نمایش نمی‌دهیم.</p></section>
    {(message || error) && <p className={error ? "dialogue-error" : "dialogue-notice"} role={error ? "alert" : "status"}>{error || message}</p>}
    {projects.length ? <section className="projects-grid">{projects.map((project) => <article className="project-card" id={`project-${project.id}`} key={project.id}>{project.cover_url ? <img src={project.cover_url} alt={project.cover_alt || ""} /> : <div className="project-cover-placeholder"><HandHeart size={28} /></div>}<div className="project-card-content"><span className="project-status">{project.status === "active" ? "در حال اجرا" : "تکمیل‌شده"}</span><h2>{project.title}</h2><p>{project.summary}</p>{project.goal && <p className="project-goal"><strong>هدف:</strong> {project.goal}</p>}{project.starts_at && <small className="project-date"><CalendarDays size={14} /> آغاز: {new Date(project.starts_at).toLocaleDateString("fa-IR")}</small>}<details><summary>جزئیات پروژه</summary><p>{project.description || project.summary}</p></details>{project.status === "active" && <button className="button button-primary" disabled={busy === project.id || joined.includes(project.id)} onClick={() => void request(project)}>{joined.includes(project.id) ? "درخواست ثبت‌شده" : busy === project.id ? "در حال ثبت…" : "درخواست مشارکت"} <ArrowUpLeft size={15} /></button>}</div></article>)}</section> : <section className="projects-empty"><HandHeart size={28} /><h2>هنوز پروژه‌ای برای نمایش تأیید نشده است</h2><p>به محض تأیید و فعال‌شدن یک پروژهٔ واقعی، جزئیات و راه مشارکت همین‌جا قرار می‌گیرد.</p><Link className="button button-outline" href="/">دیدن روایت‌های فرهنگی <ArrowUpLeft size={15} /></Link></section>}
  </div></main>;
}
