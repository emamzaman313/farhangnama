"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowUpLeft, Check, Plus, RefreshCw, UsersRound } from "lucide-react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type Project = { id: string; slug: string; title: string; summary: string; goal: string; description: string; status: string; starts_at: string | null };
type ProjectMember = { project_id: string; user_id: string; member_role: string; status: string };
type MemberProfile = { id: string; display_name: string };
type ProjectTask = { id: string; project_id: string; title: string; description: string; status: string; priority: string; assigned_to: string | null; due_at: string | null };
const taskStatus: Record<string, string> = { todo: "برای انجام", in_progress: "در حال انجام", blocked: "متوقف", done: "انجام‌شده", cancelled: "لغوشده" };

export default function AdminProjectsPage() {
  const { user, role, loading } = useSession();
  const [projects, setProjects] = useState<Project[]>([]); const [members, setMembers] = useState<ProjectMember[]>([]); const [profiles, setProfiles] = useState<MemberProfile[]>([]); const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [title, setTitle] = useState(""); const [summary, setSummary] = useState(""); const [goal, setGoal] = useState(""); const [description, setDescription] = useState("");
  const [selectedProject, setSelectedProject] = useState(""); const [taskTitle, setTaskTitle] = useState(""); const [taskDescription, setTaskDescription] = useState(""); const [taskAssignee, setTaskAssignee] = useState(""); const [taskPriority, setTaskPriority] = useState("normal"); const [taskDue, setTaskDue] = useState("");
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(""); const [error, setError] = useState("");
  const profileNames = useMemo(() => new Map(profiles.map((profile) => [profile.id, profile.display_name])), [profiles]);

  const load = useCallback(async () => {
    if (!supabase || role !== "admin") return;
    const [projectResult, memberResult, profileResult, taskResult] = await Promise.all([
      supabase.from("cultural_projects").select("id,slug,title,summary,goal,description,status,starts_at").order("created_at", { ascending: false }),
      supabase.from("project_members").select("project_id,user_id,member_role,status").order("requested_at", { ascending: false }),
      supabase.from("profiles").select("id,display_name").order("display_name").limit(1000),
      supabase.from("project_tasks").select("id,project_id,title,description,status,priority,assigned_to,due_at").order("created_at", { ascending: false }).limit(300),
    ]);
    if (projectResult.error || memberResult.error || profileResult.error || taskResult.error) { setError("بارگذاری پروژه‌ها یا اعضا انجام نشد."); return; }
    setProjects((projectResult.data || []) as Project[]); setMembers((memberResult.data || []) as ProjectMember[]); setProfiles((profileResult.data || []) as MemberProfile[]); setTasks((taskResult.data || []) as ProjectTask[]);
  }, [role]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!selectedProject && projects[0]) setSelectedProject(projects[0].id); }, [projects, selectedProject]);

  const createProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user) return; setBusy(true); setError(""); setNotice("");
    const slug = `project-${Date.now().toString(36)}`;
    const { error: insertError } = await supabase.from("cultural_projects").insert({ slug, title: title.trim(), summary: summary.trim(), goal: goal.trim(), description: description.trim(), status: "proposed", created_by: user.id });
    if (insertError) setError("ذخیرهٔ پروژه انجام نشد."); else { setNotice("پروژه در وضعیت پیشنهادی ثبت شد و هنوز عمومی نیست."); setTitle(""); setSummary(""); setGoal(""); setDescription(""); await load(); }
    setBusy(false);
  };
  const setProjectStatus = async (project: Project, status: string) => {
    if (!supabase || !user) return; setBusy(true); setError(""); setNotice("");
    const values = ["active", "completed"].includes(status) ? { status, approved_by: user.id, approved_at: new Date().toISOString() } : { status };
    const { error: updateError } = await supabase.from("cultural_projects").update(values).eq("id", project.id);
    if (updateError) setError("تغییر وضعیت پروژه انجام نشد."); else { setNotice("وضعیت پروژه به‌روز شد."); await load(); }
    setBusy(false);
  };
  const decideMember = async (member: ProjectMember, status: "active" | "declined") => {
    if (!supabase || !user) return; setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await supabase.from("project_members").update({ status, decided_by: user.id, decided_at: new Date().toISOString() }).eq("project_id", member.project_id).eq("user_id", member.user_id);
    if (updateError) setError("رسیدگی به درخواست عضویت انجام نشد."); else { setNotice(status === "active" ? "عضویت پروژه تأیید شد." : "درخواست عضویت رد شد."); await load(); }
    setBusy(false);
  };
  const createTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase || !user || !selectedProject) return; setBusy(true); setError(""); setNotice("");
    const { error: taskError } = await supabase.from("project_tasks").insert({ project_id: selectedProject, title: taskTitle.trim(), description: taskDescription.trim(), assigned_to: taskAssignee || null, priority: taskPriority, due_at: taskDue ? new Date(taskDue).toISOString() : null, created_by: user.id });
    if (taskError) setError("ساخت وظیفه انجام نشد. عضو انتخابی باید عضو فعال همین پروژه باشد."); else { setNotice("وظیفهٔ پروژه ثبت شد."); setTaskTitle(""); setTaskDescription(""); setTaskAssignee(""); setTaskDue(""); await load(); }
    setBusy(false);
  };
  const updateTaskStatus = async (task: ProjectTask, status: string) => {
    if (!supabase) return; setBusy(true); setError("");
    const { error: updateError } = await supabase.from("project_tasks").update({ status, completed_at: status === "done" ? new Date().toISOString() : null }).eq("id", task.id);
    if (updateError) setError("تغییر وضعیت وظیفه انجام نشد."); else { setNotice("وضعیت وظیفه ذخیره شد."); await load(); }
    setBusy(false);
  };

  if (loading) return <main className="workbench-shell">در حال بارگذاری…</main>;
  if (!user || role !== "admin") return <main className="workbench-shell"><h1>این بخش برای مدیران است</h1><Link href="/login" className="button button-primary">ورود به حساب</Link></main>;
  const projectMembers = members.filter((member) => member.project_id === selectedProject);
  const activeMembers = projectMembers.filter((member) => member.status === "active");
  return <main className="workbench-shell"><header className="workbench-header"><div><Link href="/admin" className="workbench-back">اتاق فرمان <ArrowUpLeft size={15}/></Link><h1>مدیریت پروژه‌های فرهنگی</h1><p>پروژه، درخواست عضویت و وظیفه‌ها را در همین پنل پیگیری کن.</p></div><button className="button button-outline" type="button" onClick={() => void load()}><RefreshCw size={15}/> تازه‌سازی</button></header>
    {(error || notice) && <p className={error ? "dialogue-error" : "dialogue-notice"} role={error ? "alert" : "status"}>{error || notice}</p>}
    <div className="workbench-layout"><form className="dialogue-card workbench-form" onSubmit={(event) => void createProject(event)}><h2><Plus size={16}/> پروژهٔ تازه</h2><label>عنوان<input required minLength={4} maxLength={180} value={title} onChange={(event)=>setTitle(event.target.value)}/></label><label>خلاصه<input required minLength={10} maxLength={600} value={summary} onChange={(event)=>setSummary(event.target.value)}/></label><label>هدف پروژه<input value={goal} onChange={(event)=>setGoal(event.target.value)}/></label><label>شرح کامل<textarea rows={5} value={description} onChange={(event)=>setDescription(event.target.value)}/></label><button className="button button-primary" disabled={busy}><Plus size={15}/> ثبت پیشنهادی</button></form>
      <section className="workbench-queue"><h2>پروژه‌ها <small>{projects.length}</small></h2>{projects.map((project)=><article className="project-admin-row" key={project.id}><h3>{project.title}</h3><p>{project.summary}</p><small dir="ltr">{project.slug} · {project.status}</small><div className="appointment-actions"><button className="button button-outline" type="button" onClick={()=>setSelectedProject(project.id)}>مدیریت اعضا و وظیفه‌ها</button>{project.status !== "active" && <button className="button button-primary" type="button" disabled={busy} onClick={()=>void setProjectStatus(project,"active")}><Check size={14}/> تأیید و انتشار</button>}{project.status === "active" && <button className="button button-outline" type="button" disabled={busy} onClick={()=>void setProjectStatus(project,"paused")}>توقف موقت</button>}{project.status !== "archived" && <button className="button button-outline" type="button" disabled={busy} onClick={()=>void setProjectStatus(project,"archived")}>بایگانی</button>}</div></article>)}{projects.length===0&&<div className="dialogue-empty">هنوز پروژه‌ای ثبت نشده است.</div>}</section>
    </div>
    {selectedProject && <section className="project-ops"><header className="workbench-header"><div><h2><UsersRound size={18}/> گروه کاری: {projects.find((project)=>project.id===selectedProject)?.title}</h2><p>{activeMembers.length} عضو فعال · {projectMembers.filter((member)=>member.status==="requested").length} درخواست در انتظار</p></div><select aria-label="انتخاب پروژه" value={selectedProject} onChange={(event)=>setSelectedProject(event.target.value)}>{projects.map((project)=><option key={project.id} value={project.id}>{project.title}</option>)}</select></header>
      <div className="workbench-layout"><section className="workbench-queue"><h2>درخواست‌های عضویت</h2>{projectMembers.map((member)=><article className="project-admin-row" key={member.user_id}><h3>{profileNames.get(member.user_id) || `عضو ${member.user_id.slice(0,8)}`}</h3><small>{member.member_role} · {member.status}</small>{member.status === "requested" && <div className="appointment-actions"><button className="button button-primary" type="button" disabled={busy} onClick={()=>void decideMember(member,"active")}><Check size={14}/> تأیید</button><button className="button button-outline" type="button" disabled={busy} onClick={()=>void decideMember(member,"declined")}>رد درخواست</button></div>}</article>)}{!projectMembers.length&&<div className="dialogue-empty">عضوی ثبت نشده است.</div>}</section>
        <form className="dialogue-card workbench-form" onSubmit={(event)=>void createTask(event)}><h2><Plus size={16}/> وظیفهٔ پروژه</h2><label>عنوان<input required minLength={3} maxLength={180} value={taskTitle} onChange={(event)=>setTaskTitle(event.target.value)}/></label><label>شرح<textarea rows={3} value={taskDescription} onChange={(event)=>setTaskDescription(event.target.value)}/></label><label>واگذاری به عضو<select value={taskAssignee} onChange={(event)=>setTaskAssignee(event.target.value)}><option value="">بدون واگذاری</option>{activeMembers.map((member)=><option key={member.user_id} value={member.user_id}>{profileNames.get(member.user_id) || member.user_id.slice(0,8)}</option>)}</select></label><label>اولویت<select value={taskPriority} onChange={(event)=>setTaskPriority(event.target.value)}><option value="low">کم</option><option value="normal">معمولی</option><option value="high">زیاد</option><option value="urgent">فوری</option></select></label><label>مهلت اختیاری<input type="datetime-local" value={taskDue} onChange={(event)=>setTaskDue(event.target.value)}/></label><button className="button button-primary" disabled={busy}><Plus size={15}/> افزودن وظیفه</button></form>
      </div>
      <section className="workbench-queue"><h2>وظیفه‌ها <small>{tasks.filter((task)=>task.project_id===selectedProject).length}</small></h2>{tasks.filter((task)=>task.project_id===selectedProject).map((task)=><article className="project-admin-row task-admin-row" key={task.id}><div><h3>{task.title}</h3><p>{task.description}</p><small>{task.priority} · {task.assigned_to ? profileNames.get(task.assigned_to) || task.assigned_to.slice(0,8) : "بدون مسئول"}{task.due_at ? ` · مهلت ${new Date(task.due_at).toLocaleDateString("fa-IR")}` : ""}</small></div><select aria-label={`وضعیت ${task.title}`} value={task.status} disabled={busy} onChange={(event)=>void updateTaskStatus(task,event.target.value)}>{Object.entries(taskStatus).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></article>)}{!tasks.some((task)=>task.project_id===selectedProject)&&<div className="dialogue-empty">برای این پروژه وظیفه‌ای نیست.</div>}</section>
    </section>}
  </main>;
}
