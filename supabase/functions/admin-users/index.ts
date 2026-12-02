import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "برای دیدن فهرست کاربران وارد حساب مدیر شو." }, 401);

  const caller = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await caller.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "نشست ورود منقضی شده است." }, 401);

  const { data: role, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", authData.user.id).maybeSingle();
  if (roleError) return json({ error: "بررسی دسترسی مدیر انجام نشد." }, 503);
  if (role?.role !== "admin") return json({ error: "فقط مدیر می‌تواند فهرست کاربران را ببیند." }, 403);

  let input: { page?: unknown; perPage?: unknown } = {};
  try { input = await request.json(); } catch { return json({ error: "درخواست صفحه‌بندی معتبر نیست." }, 400); }
  const page = Math.max(1, Math.min(10000, Math.floor(Number(input.page) || 1)));
  const perPage = Math.max(10, Math.min(50, Math.floor(Number(input.perPage) || 30)));
  const { data, error: usersError } = await admin.auth.admin.listUsers({ page, perPage });
  if (usersError) return json({ error: "فهرست کاربران در دسترس نیست." }, 503);
  const users = data.users || [];
  const ids = users.map((item) => item.id);
  const { data: profiles, error: profileError } = ids.length
    ? await admin.from("profiles").select("id,display_name,avatar_url").in("id", ids)
    : { data: [], error: null };
  if (profileError) return json({ error: "اطلاعات نمایشی کاربران بارگذاری نشد." }, 503);
  const profilesById = new Map((profiles || []).map((item) => [item.id, item]));

  return json({
    page,
    perPage,
    nextPage: users.length === perPage ? page + 1 : null,
    users: users.map((item) => ({
      id: item.id,
      email: item.email || "",
      createdAt: item.created_at,
      lastSignInAt: item.last_sign_in_at,
      profile: profilesById.get(item.id) || { id: item.id, display_name: "", avatar_url: null },
    })),
  });
});
