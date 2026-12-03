"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowUpLeft, BadgeCheck, RefreshCw, Shield, UserPlus } from "lucide-react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type Role = { code: string; name: string; ordinal: number; department_id: string; symbol: string; badge_label: string; active: boolean };
type Member = { id: string; display_name: string };
type Approval = { approver_id: string; decision: "approved" | "rejected" };
type Assignment = {
  assignment_id: string; role_code: string; role_name: string; symbol: string; badge_label: string;
  duties: string; limitations: string; permission_list: string; status: string; scope_type: string;
  scope_id: string | null; reason: string; starts_at: string; ends_at: string | null; assigned_by: string;
};

const fmt = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" });
const statusNames: Record<string, string> = {
  pending_approval: "در انتظار دو تأیید", pending_acceptance: "در انتظار پذیرش عضو", active: "فعال",
  rejected: "ردشده", suspended: "معلق", ended: "پایان‌یافته", cancelled: "لغوشده",
};

export default function OrganizationAdminPage() {
  const { user, role, loading } = useSession();
  const [roles, setRoles] = useState<Role[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentUsers, setAssignmentUsers] = useState<Record<string, string>>({});
  const [approvals, setApprovals] = useState<Record<string, Approval[]>>({});
  const [isSuperadmin, setIsSuperadmin] = useState(false);
  const [roleCode, setRoleCode] = useState("");
  const [memberId, setMemberId] = useState("");
  const [scopeType, setScopeType] = useState("global");
  const [scopeId, setScopeId] = useState("");
  const [reason, setReason] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!supabase || role !== "admin") return;
    setError("");
    const [roleResult, memberResult, appointmentResult, approvalResult, assignmentUsersResult, superadminResult] = await Promise.all([
      supabase.from("roles").select("code,name,ordinal,department_id,symbol,badge_label,active").order("ordinal"),
      supabase.from("profiles").select("id,display_name").order("display_name").limit(1000),
      supabase.rpc("get_my_role_appointments"),
      supabase.from("role_assignment_approvals").select("assignment_id,approver_id,decision"),
      supabase.from("user_role_assignments").select("id,user_id"),
      supabase.rpc("is_site_superadmin"),
    ]);
    const failure = roleResult.error || memberResult.error || appointmentResult.error || approvalResult.error || assignmentUsersResult.error || superadminResult.error;
    if (failure) { setError("اطلاعات ساختار سازمانی بارگذاری نشد؛ اتصال و دسترسی نقش را بررسی کن."); return; }
    setRoles((roleResult.data || []) as Role[]);
    setMembers((memberResult.data || []) as Member[]);
    setAssignments((appointmentResult.data || []) as Assignment[]);
    setIsSuperadmin(Boolean(superadminResult.data));
    setAssignmentUsers(Object.fromEntries((assignmentUsersResult.data || []).map((row) => [row.id, row.user_id])));
    const grouped: Record<string, Approval[]> = {};
    for (const row of approvalResult.data || []) {
      const approval = row as { assignment_id: string; approver_id: string; decision: "approved" | "rejected" };
      (grouped[approval.assignment_id] ||= []).push({ approver_id: approval.approver_id, decision: approval.decision });
    }
    setApprovals(grouped);
  }, [role]);

  useEffect(() => { void load(); }, [load]);
  const memberNames = useMemo(() => new Map(members.map((member) => [member.id, member.display_name])), [members]);
  const selectedRole = roles.find((item) => item.code === roleCode);

  const createAppointment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user || !selectedRole || !memberId) return;
    if (memberId === user.id && !isSuperadmin) { setError("برای جلوگیری از انتصاب خود، عضو دیگری را انتخاب کن."); return; }
    if (["department", "project"].includes(scopeType) && !scopeId.trim()) { setError("برای محدودهٔ بخشی یا پروژه‌ای باید شناسهٔ محدوده را وارد کنی."); return; }
    if (endsAt && startsAt && new Date(endsAt) <= new Date(startsAt)) { setError("تاریخ پایان باید بعد از تاریخ شروع باشد."); return; }
    setBusy(true); setError(""); setNotice("");
    const { data, error: insertError } = await supabase.from("user_role_assignments").insert({
      user_id: memberId, role_code: selectedRole.code, scope_type: scopeType,
      scope_id: ["department", "project"].includes(scopeType) ? scopeId.trim() : null,
      is_primary: false, status: isSuperadmin ? "active" : selectedRole.code === "role_01" ? "pending_approval" : "pending_acceptance",
      reason: reason.trim(), assigned_by: user.id,
      starts_at: startsAt ? new Date(startsAt).toISOString() : new Date().toISOString(),
      ends_at: endsAt ? new Date(endsAt).toISOString() : null,
      accepted_at: isSuperadmin ? new Date().toISOString() : null,
    }).select("id").single();
    if (insertError || !data) setError("ثبت انتصاب انجام نشد. احتمالاً مجوز یا محدودهٔ انتخابی معتبر نیست.");
    else {
      let approvalFailed = false;
      if (selectedRole.code === "role_01" && !isSuperadmin) {
        const { error: approvalError } = await supabase.from("role_assignment_approvals").insert({ assignment_id: data.id, approver_id: user.id, decision: "approved", reason: "تأیید نخست در پنل سازمانی" });
        if (approvalError) { approvalFailed = true; setError("درخواست انتصاب مالک ثبت شد، اما تأیید نخست ذخیره نشد. از فهرست زیر دوباره بررسی کن."); }
      }
      if (!approvalFailed) setNotice(isSuperadmin ? "انتصاب با دسترسی مدیر ارشد مستقیماً فعال شد و در سوابق ثبت شد." : selectedRole.code === "role_01" ? "درخواست سمت مالک ثبت شد؛ تأییدکنندهٔ دیگری باید آن را بررسی کند." : "انتصاب ثبت شد و برای پذیرش به پروفایل عضو فرستاده شد.");
      setRoleCode(""); setMemberId(""); setReason(""); setScopeId(""); setStartsAt(""); setEndsAt(""); await load();
    }
    setBusy(false);
  };

  const approveOwnerAppointment = async (assignmentId: string) => {
    if (!supabase || !user) return;
    if ((approvals[assignmentId] || []).some((approval) => approval.approver_id === user.id)) { setError("تأیید قبلی تو ثبت شده؛ تأییدکنندهٔ مستقل دیگری لازم است."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: approvalError } = await supabase.from("role_assignment_approvals").insert({ assignment_id: assignmentId, approver_id: user.id, decision: "approved", reason: "تأیید از پنل سازمانی" });
    if (approvalError) setError("تأیید ثبت نشد؛ ممکن است شخص دیگری قبلاً با حساب تو تأیید کرده باشد.");
    else { setNotice("تأیید تو ثبت شد. با رسیدن به دو تأیید مستقل، درخواست برای پذیرش عضو فرستاده می‌شود."); await load(); }
    setBusy(false);
  };

  if (loading) return <main className="workbench-shell">در حال بارگذاری…</main>;
  if (!user || role !== "admin") return <main className="workbench-shell"><h1>این بخش برای مدیران است</h1><Link href="/login" className="button button-primary">ورود به حساب</Link></main>;

  return <main className="workbench-shell">
    <header className="workbench-header"><div><Link href="/admin" className="workbench-back">اتاق فرمان <ArrowUpLeft size={15} /></Link><h1>سازمان و انتصاب‌ها</h1><p>{isSuperadmin ? "مدیر ارشد می‌تواند سمت‌ها را مستقیم و با ثبت سوابق فعال کند." : "برای هر عضو سمت و محدوده تعیین کن؛ فعال‌شدن دسترسی پس از پذیرش عضو انجام می‌شود."}</p></div><button className="button button-outline" type="button" onClick={() => void load()}><RefreshCw size={15} /> تازه‌سازی</button></header>
    {(error || notice) && <p className={error ? "dialogue-error" : "dialogue-notice"} role={error ? "alert" : "status"}>{error || notice}</p>}
    <div className="workbench-layout">
      <form className="dialogue-card workbench-form" onSubmit={(event) => void createAppointment(event)}>
        <h2><UserPlus size={17} /> اعطای سمت به عضو</h2>
        <label>عضو<select required value={memberId} onChange={(event) => setMemberId(event.target.value)}><option value="">انتخاب عضو</option>{members.map((member) => <option key={member.id} value={member.id}>{member.display_name} · {member.id.slice(0, 8)}</option>)}</select></label>
        <label>سمت<select required value={roleCode} onChange={(event) => setRoleCode(event.target.value)}><option value="">انتخاب از کاتالوگ سمت‌ها</option>{roles.filter((item) => item.active).map((item) => <option key={item.code} value={item.code}>{item.symbol} {item.ordinal}. {item.name}</option>)}</select></label>
        {selectedRole && <div className="admin-note"><BadgeCheck size={16} /><span>{selectedRole.badge_label} · کد {selectedRole.code}{isSuperadmin ? " · فعال‌سازی مستقیم توسط مدیر ارشد" : selectedRole.code === "role_01" ? " · نیازمند دو تأییدکنندهٔ جدا" : " · پذیرش توسط عضو لازم است"}</span></div>}
        <label>محدوده<select value={scopeType} onChange={(event) => setScopeType(event.target.value)}><option value="global">سراسری</option><option value="department">بخش</option><option value="project">پروژه</option><option value="assigned">موارد ارجاع‌شده</option><option value="own">موردهای خود عضو</option></select></label>
        {["department", "project"].includes(scopeType) && <label>شناسهٔ بخش یا پروژه<input required value={scopeId} onChange={(event) => setScopeId(event.target.value)} maxLength={100} /></label>}
        <label>دلیل انتصاب<textarea required minLength={8} maxLength={1200} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <label>شروع اختیاری<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></label>
        <label>پایان اختیاری<input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} /></label>
        <button className="button button-primary" disabled={busy || !roles.length || !members.length}><UserPlus size={15} />{busy ? "در حال ثبت…" : "ثبت سمت برای عضو"}</button>
      </form>
      <section className="workbench-queue"><h2>انتصاب‌ها <small>{assignments.length}</small></h2>
        {assignments.map((item) => {
          const itemApprovals = approvals[item.assignment_id] || [];
          const myApproval = itemApprovals.some((approval) => approval.approver_id === user.id);
          return <article className="project-admin-row" key={item.assignment_id}>
            <h3>{item.symbol} {item.role_name}</h3><p>{memberNames.get(assignmentUsers[item.assignment_id] || "") || `عضو ${assignmentUsers[item.assignment_id]?.slice(0, 8) || "نامشخص"}`}</p>
            <p>{item.reason}</p><small>{item.scope_type}{item.scope_id ? ` · ${item.scope_id}` : ""} · شروع {fmt.format(new Date(item.starts_at))}{item.ends_at ? ` · پایان ${fmt.format(new Date(item.ends_at))}` : ""}</small>
            <div className="admin-note"><Shield size={15} /><span>مجوزهای این سمت: <span dir="ltr">{item.permission_list || "ثبت نشده"}</span></span></div>
            <div className="appointment-actions"><span className="project-status">{statusNames[item.status] || item.status}</span>{item.status === "pending_approval" && <><span className="project-status">تأییدها: {itemApprovals.filter((approval) => approval.decision === "approved").length}/2</span>{!myApproval && <button className="button button-primary" type="button" disabled={busy} onClick={() => void approveOwnerAppointment(item.assignment_id)}><BadgeCheck size={14} /> تأیید مستقل</button>}</>}</div>
          </article>;
        })}
        {!assignments.length && <div className="dialogue-empty">انتصابی ثبت نشده است.</div>}
      </section>
    </div>
    <section className="workbench-queue role-catalog"><h2>کاتالوگ سمت‌ها <small>{roles.length}</small></h2><div className="role-catalog-grid">{roles.map((item) => <article key={item.code}><span>{item.symbol}</span><div><b>{item.ordinal}. {item.name}</b><small>{item.badge_label} · {item.department_id}</small></div><code dir="ltr">{item.code}</code></article>)}</div></section>
  </main>;
}
