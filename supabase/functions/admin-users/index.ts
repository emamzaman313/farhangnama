import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

async function hasGlobalPermission(userId: string, permissionCode: string) {
  const { data: assignments, error: assignmentError } = await admin
    .from("user_role_assignments")
    .select("role_code,starts_at,ends_at")
    .eq("user_id", userId)
    .eq("scope_type", "global")
    .eq("status", "active");
  if (assignmentError || !assignments?.length) return false;
  const now = Date.now();
  const active = assignments.filter((item) =>
    new Date(item.starts_at).getTime() <= now &&
    (!item.ends_at || new Date(item.ends_at).getTime() > now)
  );
  const roleCodes = [...new Set(active.map((item) => item.role_code))];
  if (!roleCodes.length) return false;
  const { data: grants, error: grantError } = await admin
    .from("role_permissions")
    .select("role_code")
    .in("role_code", roleCodes)
    .eq("permission_code", permissionCode)
    .eq("scope_type", "global");
  return !grantError && !!grants?.length;
}


Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "برای ادامه باید وارد حساب شوی." }, 401);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return json({ error: "درخواست معتبر نیست." }, 400); }

  const caller = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await caller.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "نشست ورود منقضی شده است." }, 401);
  const callerId = authData.user.id;
  const action = clean(input.action, 32) || "list";
  const { data: callerRole, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", callerId).maybeSingle();
  if (roleError) return json({ error: "بررسی دسترسی انجام نشد." }, 503);
  const isAdmin = callerRole?.role === "admin";

  if (action === "pending") {
    const now = new Date();
    const { data, error } = await admin.from("member_admin_actions").select("id,action_type,title,body,created_at,display_mode,display_limit,display_count,expires_at")
      .eq("user_id", callerId).in("action_type", ["warning", "announcement"]).is("revoked_at", null)
      .order("created_at", { ascending: true }).limit(10);
    if (error) return json({ error: "پیام‌های حساب بارگیری نشدند." }, 503);
    const eligible = (data || []).filter((notice) => {
      if (notice.display_mode === "forever") return true;
      if (notice.display_mode === "days") return !!notice.expires_at && new Date(notice.expires_at) > now;
      return (notice.display_count || 0) < (notice.display_limit || 1);
    });
    for (const notice of eligible) {
      if (notice.display_mode !== "forever") {
        const { error: updateError } = await admin.from("member_admin_actions")
          .update({ display_count: (notice.display_count || 0) + 1 }).eq("id", notice.id);
        if (updateError) return json({ error: "ثبت نمایش پیام انجام نشد." }, 503);
      }
    }
    return json({ notices: eligible.map((notice) => ({
      ...notice,
      href: notice.title === "تبریک! دسترسی مدیریتی محدود شما فعال شد" ? "/staff" : null,
    })) });
  }
  if (action === "acknowledge") {
    const noticeId = clean(input.noticeId, 64);
    if (!uuid(noticeId)) return json({ error: "شناسهٔ پیام معتبر نیست." }, 400);
    const { data, error } = await admin.from("member_admin_actions").update({ acknowledged_at: new Date().toISOString() })
      .eq("id", noticeId).eq("user_id", callerId).in("action_type", ["warning", "announcement"]).is("acknowledged_at", null).select("id").maybeSingle();
    if (error) return json({ error: "ثبت مشاهدهٔ پیام انجام نشد." }, 503);
    return data ? json({ ok: true }) : json({ error: "این پیام پیدا نشد." }, 404);
  }
  if (action === "heartbeat") {
    const { error } = await admin.rpc("record_member_activity", { p_user_id: callerId });
    if (error) return json({ error: "ثبت زمان حضور انجام نشد." }, 503);
    return json({ ok: true });
  }

  if (action === "staff_list") {
    if (!await hasGlobalPermission(callerId, "user.profile_limited")) return json({ error: "مجوز مشاهده فهرست اعضا را نداری." }, 403);
    const { data: profiles, error } = await admin.from("profiles")
      .select("id,display_name,avatar_url,created_at")
      .order("created_at", { ascending: false }).limit(200);
    if (error) return json({ error: "فهرست اعضا بارگذاری نشد." }, 503);
    return json({ users: profiles || [] });
  }

  if (action === "staff_notice") {
    if (!await hasGlobalPermission(callerId, "member.notice.issue")) return json({ error: "مجوز ارسال پیام مدیریتی را نداری." }, 403);
    const userId = clean(input.userId, 64);
    const actionType = input.actionType === "warning" ? "warning" : input.actionType === "announcement" ? "announcement" : "";
    const title = clean(input.title, 120);
    const body = clean(input.body, 2000);
    if (!uuid(userId) || userId === callerId || !actionType || !body) return json({ error: "اطلاعات پیام معتبر نیست." }, 400);
    const { data: target, error: targetError } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
    if (targetError || !target) return json({ error: "عضو انتخاب‌شده پیدا نشد." }, 404);
    const { error } = await admin.from("member_admin_actions").insert({
      user_id: userId, action_type: actionType, title: title || (actionType === "warning" ? "اخطار مدیریت" : "اعلامیه مدیریت"),
      body, reason: "", created_by: callerId, display_mode: "opens", display_limit: 1, display_count: 0,
    });
    if (error) return json({ error: "ثبت پیام مدیریتی انجام نشد." }, 503);
    return json({ ok: true, displayed: "once" });
  }

  if (!isAdmin) return json({ error: "فقط مدیر می‌تواند این بخش را مدیریت کند." }, 403);

  if (["ban", "mute", "warning", "announcement"].includes(action)) {
    const userId = clean(input.userId, 64);
    if (!uuid(userId) || userId === callerId) return json({ error: "عضو انتخاب‌شده معتبر نیست." }, 400);
    const { data: targetRole } = await admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    if ((action === "ban" || action === "mute") && targetRole?.role === "admin") return json({ error: "حساب مدیر را نمی‌توان بن یا میوت کرد." }, 403);
    const reason = clean(input.reason, 500);
    const title = clean(input.title, 120);
    const body = clean(input.body, 2000);
    let expiresAt: string | null = null;
    if (action === "ban" || action === "mute") {
      const durationSeconds = Number(input.durationSeconds);
      const permanent = action === "ban" && input.permanent === true;
      if (!permanent && (!Number.isInteger(durationSeconds) || durationSeconds < 60 || durationSeconds > 3153600000)) return json({ error: "مدت محدودیت معتبر نیست." }, 400);
      if (!permanent) expiresAt = new Date(Date.now() + durationSeconds * 1000).toISOString();
      if (action === "ban") {
        const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: permanent ? "876000h" : `${durationSeconds}s` });
        if (error) return json({ error: "بن حساب در سرویس ورود اعمال نشد." }, 503);
      }
    } else if (!body) return json({ error: "متن پیام را بنویس." }, 400);
    let displayMode: "opens" | "days" | "forever" = "opens";
    let displayLimit = 1;
    if (action === "warning" || action === "announcement") {
      const requestedMode = input.displayMode;
      const amount = Number(input.displayAmount);
      if (requestedMode === "opens" && [1, 2, 5, 10, 100].includes(amount)) {
        displayMode = "opens"; displayLimit = amount;
      } else if (requestedMode === "days" && [1, 2, 3, 4, 7, 30, 60, 100, 365].includes(amount)) {
        displayMode = "days"; expiresAt = new Date(Date.now() + amount * 86400000).toISOString();
      } else if (requestedMode === "forever") {
        displayMode = "forever"; expiresAt = null;
      } else return json({ error: "تعداد دفعات یا مدت نمایش معتبر نیست." }, 400);
    }
    const { error } = await admin.from("member_admin_actions").insert({ user_id: userId, action_type: action, title, body, reason, created_by: callerId, expires_at: expiresAt, display_mode: displayMode, display_limit: displayLimit });
    if (error) return json({ error: "ثبت اقدام مدیریتی انجام نشد." }, 503);
    return json({ ok: true });
  }

  if (action === "remove_restriction") {
    const userId = clean(input.userId, 64);
    const kind = input.kind === "ban" ? "ban" : "mute";
    if (!uuid(userId)) return json({ error: "عضو انتخاب‌شده معتبر نیست." }, 400);
    if (kind === "ban") {
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
      if (error) return json({ error: "رفع بن در سرویس ورود انجام نشد." }, 503);
    }
    const { error } = await admin.from("member_admin_actions").update({ revoked_at: new Date().toISOString() }).eq("user_id", userId).eq("action_type", kind).is("revoked_at", null);
    if (error) return json({ error: "ثبت رفع محدودیت انجام نشد." }, 503);
    return json({ ok: true });
  }

  if (action === "detail") {
    const userId = clean(input.userId, 64);
    if (!uuid(userId)) return json({ error: "شناسهٔ عضو معتبر نیست." }, 400);
    const [{ data: target, error: targetError }, { data: profile }, { data: activity }, { data: actions }, { data: sessions }] = await Promise.all([
      admin.auth.admin.getUserById(userId),
      admin.from("profiles").select("id,display_name,avatar_url,created_at").eq("id", userId).maybeSingle(),
      admin.from("member_activity").select("active_seconds,last_seen_at").eq("user_id", userId).maybeSingle(),
      admin.from("member_admin_actions").select("id,action_type,title,body,reason,created_at,expires_at,revoked_at,acknowledged_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(40),
      admin.rpc("admin_member_auth_sessions", { p_user_id: userId }),
    ]);
    if (targetError || !target.user) return json({ error: "اطلاعات عضو پیدا نشد." }, 404);
    const count = async (table: string, field: string) => {
      const { count: total, error } = await admin.from(table).select("*", { count: "exact", head: true }).eq(field, userId);
      return error ? null : total || 0;
    };
    const [posts, comments, reactions, questions, submissions, tickets, chatMessages] = await Promise.all([
      count("posts", "author_id"), count("comments", "user_id"), count("post_reactions", "user_id"), count("community_questions", "created_by"),
      count("content_submissions", "author_id"), count("support_tickets", "user_id"), count("chat_messages", "author_id"),
    ]);
    return json({
      user: { id: target.user.id, email: target.user.email || "", createdAt: target.user.created_at, lastSignInAt: target.user.last_sign_in_at, emailConfirmedAt: target.user.email_confirmed_at },
      profile: profile || { display_name: "", avatar_url: null }, activity: { activeSeconds: activity?.active_seconds || 0, lastSeenAt: activity?.last_seen_at || null },
      counts: { posts, comments, reactions, questions, submissions, tickets, chatMessages, polls: null }, sessions: sessions || [], actions: actions || [],
    });
  }

  if (action !== "list") return json({ error: "درخواست نامعتبر است." }, 400);
  const page = Math.max(1, Math.min(10000, Math.floor(Number(input.page) || 1)));
  const perPage = Math.max(10, Math.min(50, Math.floor(Number(input.perPage) || 30)));
  const { data, error: usersError } = await admin.auth.admin.listUsers({ page, perPage });
  if (usersError) return json({ error: "فهرست کاربران در دسترس نیست." }, 503);
  const users = data.users || [];
  const ids = users.map((item) => item.id);
  const [{ data: profiles, error: profileError }, { data: actions }] = await Promise.all([
    ids.length ? admin.from("profiles").select("id,display_name,avatar_url").in("id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length ? admin.from("member_admin_actions").select("user_id,action_type,expires_at,revoked_at").in("user_id", ids).in("action_type", ["ban", "mute"]).is("revoked_at", null) : Promise.resolve({ data: [], error: null }),
  ]);
  if (profileError) return json({ error: "اطلاعات نمایشی کاربران بارگذاری نشد." }, 503);
  const profilesById = new Map((profiles || []).map((item) => [item.id, item]));
  const restrictions = new Map<string, { ban: boolean; mute: boolean }>();
  for (const item of actions || []) {
    if (item.expires_at && new Date(item.expires_at).getTime() <= Date.now()) continue;
    const value = restrictions.get(item.user_id) || { ban: false, mute: false };
    if (item.action_type === "ban") value.ban = true;
    if (item.action_type === "mute") value.mute = true;
    restrictions.set(item.user_id, value);
  }
  return json({ page, perPage, nextPage: users.length === perPage ? page + 1 : null,
    users: users.map((item) => ({ id: item.id, email: item.email || "", createdAt: item.created_at, lastSignInAt: item.last_sign_in_at,
      profile: profilesById.get(item.id) || { id: item.id, display_name: "", avatar_url: null }, restrictions: restrictions.get(item.id) || { ban: false, mute: false } })) });
});
