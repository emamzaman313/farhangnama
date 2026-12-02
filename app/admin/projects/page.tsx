"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpLeft, Check, Plus, RefreshCw } from "lucide-react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type Project = { id: string; slug: string; title: string; summary: string; goal: string; description: string; status: string; starts_at: string | null };
export default function AdminProjectsPage() {
  const { user, role, loading } = useSession();
  const [projects, setProjects] = useState<Project[]>([]);
  const [title, setTitle] = useState(""); const [summary, setSummary] = useState(""); const [goal, setGoal] = useState(""); const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(""); const [error, setError] = useState("");
  const load = useCallback(async () => { if (!supabase || role !== "admin") return; const { data, error: resultError } = await supabase.from("cultural_projects").select("id,slug,title,summary,goal,description,status,starts_at").order("created_at", { ascending: false }); if (resultError) setError("بارگذاری پروژه‌ها انجام نشد."); else setProjects((data || []) as Project[]); }, [role]);
  useEffect(() => { void load(); }, [load]);
  const createProject = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!supabase || !user) return; setBusy(true); setError(""); setNotice(""); const slug = `project-${Date.now().toString(36)}`; const { error: insertError } = await supabase.from("cultural_projects").insert({ slug, title: title.trim(), summary: summary.trim(), goal: goal.trim(), description: description.trim(), status: "proposed", created_by: user.id }); if (insertError) setError("ذخیرهٔ پروژه انجام نشد."); else { setNotice("پروژه در وضعیت پیشنهادی ذخیره شد؛ پس از تکمیل جزئیات و تأیید می‌توان آن را عمومی کرد."); setTitle(""); setSummary(""); setGoal(""); setDescription(""); await load(); } setBusy(false); };
  const setStatus = async (project: Project, status: string) => { if (!supabase || !user) return; setBusy(true); const values = ["active","completed"].includes(status) ? { status, approved_by: user.id, approved_at: new Date().toISOString() } : { status }; const { error: updateError } = await supabase.from("cultural_projects").update(values).eq("id", project.id); if (updateError) setError("تغییر وضعیت پروژه انجام نشد."); else { setNotice("وضعیت پروژه به‌روز شد."); await load(); } setBusy(false); };
  if (loading) return <main className="workbench-shell">در حال بارگذاری…</main>;
  if (!user || role !== "admin") return <main className="workbench-shell"><h1>این بخش برای مدیران است</h1><Link href="/login" className="button button-primary">ورود به حساب</Link></main>;
  return <main className="workbench-shell"><header className="workbench-header"><div><Link href="/admin" className="workbench-back">اتاق فرمان <ArrowUpLeft size={15}/></Link><h1>مدیریت پروژه‌های فرهنگی</h1><p>پروژه تا زمان تأیید در فهرست عمومی نمایش داده نمی‌شود.</p></div><button className="button button-outline" onClick={() => void load()}><RefreshCw size={15}/> تازه‌سازی</button></header>
    {(error || notice) && <p className={error ? "dialogue-error" : "dialogue-notice"} role={error ? "alert" : "status"}>{error || notice}</p>}
    <div className="workbench-layout"><form className="dialogue-card workbench-form" onSubmit={createProject}><h2><Plus size={16}/> پروژهٔ تازه</h2><label>عنوان<input required minLength={4} maxLength={180} value={title} onChange={(e)=>setTitle(e.target.value)}/></label><label>خلاصه<input required minLength={10} maxLength={600} value={summary} onChange={(e)=>setSummary(e.target.value)}/></label><label>هدف پروژه<input value={goal} onChange={(e)=>setGoal(e.target.value)}/></label><label>شرح کامل<textarea rows={5} value={description} onChange={(e)=>setDescription(e.target.value)}/></label><button className="button button-primary" disabled={busy}><Plus size={15}/> ثبت پیشنهادی</button></form>
    <section className="workbench-queue"><h2>پروژه‌ها <small>{projects.length}</small></h2>{projects.map((project)=><article className="project-admin-row" key={project.id}><h3>{project.title}</h3><p>{project.summary}</p><small dir="ltr">{project.slug}</small><div className="appointment-actions">{project.status !== "active" && <button className="button button-primary" disabled={busy} onClick={()=>void setStatus(project,"active")}><Check size={14}/> تأیید و انتشار</button>}{project.status === "active" && <button className="button button-outline" disabled={busy} onClick={()=>void setStatus(project,"paused")}>توقف موقت</button>}{project.status !== "archived" && <button className="button button-outline" disabled={busy} onClick={()=>void setStatus(project,"archived")}>بایگانی</button>}<span className="project-status">{project.status}</span></div></article>)}{projects.length===0&&<div className="dialogue-empty">هنوز پروژه‌ای ثبت نشده است.</div>}</section></div>
  </main>;
}
