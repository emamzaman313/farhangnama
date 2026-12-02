import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

type RateAction = "create" | "lookup" | "reply" | "poll";
type Action = RateAction | "poll_vote" | "poll_results";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: corsHeaders });
const cleanText = (value: unknown, max: number) => typeof value === "string" ? value.trim().replace(/\u0000/g, "").slice(0, max) : "";
const digest = async (value: string) => {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};
const rateKey = async (request: Request, action: Action) => {
  const ip = (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown").split(",")[0].trim();
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${action}:${ip}`));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const rateLimit = async (request: Request, action: RateAction) => {
  const { data, error } = await admin.rpc("consume_question_rate_limit", {
    p_key_hash: await rateKey(request, action), p_action: action,
    p_limit: action === "create" ? 5 : action === "reply" ? 20 : 30,
    p_window_seconds: action === "create" ? 3600 : 3600,
  });
  return !error && data === true;
};
const getQuestionForToken = async (token: string) => {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const tokenHash = await digest(token);
  const { data, error } = await admin.from("question_private_tokens")
    .select("question_id, community_questions(id, title, body, category_id, visibility, status, is_published, published_question, published_answer_short, published_answer, created_at, updated_at)")
    .eq("token_hash", tokenHash).is("revoked_at", null).maybeSingle();
  if (error || !data?.question_id || !data.community_questions) return null;
  await admin.from("question_private_tokens").update({ last_used_at: new Date().toISOString() }).eq("question_id", data.question_id);
  const { data: messages } = await admin.from("question_messages").select("id, author_kind, body, created_at")
    .eq("question_id", data.question_id).eq("is_internal", false).order("created_at", { ascending: true });
  return { question: data.community_questions, messages: messages || [] };
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return json({ error: "متن درخواست خوانا نیست." }, 400); }
  const action = input.action as Action;
  if (!["create", "lookup", "reply", "poll_vote", "poll_results"].includes(action)) return json({ error: "درخواست نامعتبر است." }, 400);
  const rateAction: RateAction = action === "poll_vote" || action === "poll_results" ? "poll" : action;
  if (!await rateLimit(request, rateAction)) return json({ error: "تعداد درخواست‌ها زیاد شده. کمی بعد دوباره تلاش کن." }, 429);

  if (action === "poll_vote" || action === "poll_results") {
    const pollId = cleanText(input.pollId, 64);
    if (!/^[0-9a-f-]{36}$/i.test(pollId)) return json({ error: "شناسهٔ نظرسنجی معتبر نیست." }, 400);
    const { data: poll } = await admin.from("polls").select("id,status,starts_at,ends_at,show_results")
      .eq("id", pollId).maybeSingle();
    if (!poll) return json({ error: "نظرسنجی پیدا نشد." }, 404);
    const now = Date.now();
    if (action === "poll_vote") {
      if (poll.status !== "active" || (poll.starts_at && new Date(poll.starts_at).getTime() > now) || (poll.ends_at && new Date(poll.ends_at).getTime() <= now)) return json({ error: "این نظرسنجی اکنون رأی نمی‌پذیرد." }, 409);
      const sessionKey = cleanText(input.sessionKey, 64);
      if (!/^[A-Za-z0-9_-]{43}$/.test(sessionKey) || typeof input.response !== "object" || input.response === null || Array.isArray(input.response)) return json({ error: "رأی نامعتبر است." }, 400);
      const { data: questions, error: questionError } = await admin.from("poll_questions").select("id,question_type,required,settings").eq("poll_id", pollId).order("sort_order");
      if (questionError || !questions?.length) return json({ error: "ساختار نظرسنجی کامل نیست." }, 409);
      const { data: options } = await admin.from("poll_options").select("id,question_id").in("question_id", questions.map((question) => question.id));
      const optionsByQuestion = new Map<string, Set<string>>();
      for (const option of options || []) { if (!optionsByQuestion.has(option.question_id)) optionsByQuestion.set(option.question_id, new Set()); optionsByQuestion.get(option.question_id)!.add(option.id); }
      const submitted = input.response as Record<string, unknown>;
      const response: Record<string, unknown> = {};
      for (const question of questions) {
        const answer = submitted[question.id];
        if ((answer === undefined || answer === null || answer === "" || (Array.isArray(answer) && answer.length === 0)) && question.required) return json({ error: "به همهٔ پرسش‌های ضروری پاسخ بده." }, 400);
        if (answer === undefined || answer === null || answer === "" || (Array.isArray(answer) && answer.length === 0)) continue;
        const validOptions = optionsByQuestion.get(question.id) || new Set<string>();
        if (question.question_type === "single" && (typeof answer !== "string" || !validOptions.has(answer))) return json({ error: "یکی از گزینه‌های معتبر را انتخاب کن." }, 400);
        if (question.question_type === "multiple" || question.question_type === "ranking") {
          if (!Array.isArray(answer) || answer.some((value) => typeof value !== "string" || !validOptions.has(value)) || (question.question_type === "ranking" && new Set(answer).size !== answer.length)) return json({ error: "گزینه‌های انتخاب‌شده معتبر نیستند." }, 400);
        }
        if (question.question_type === "scale") { const settings = question.settings as { min?: number; max?: number }; const min = settings.min ?? 1; const max = settings.max ?? 5; if (typeof answer !== "number" || !Number.isInteger(answer) || answer < min || answer > max) return json({ error: "امتیاز باید در بازهٔ اعلام‌شده باشد." }, 400); }
        if (question.question_type === "short_text" || question.question_type === "long_text") { if (typeof answer !== "string" || answer.trim().length > (question.question_type === "short_text" ? 300 : 3000)) return json({ error: "متن پاسخ بلندتر از حد مجاز است." }, 400); response[question.id] = answer.trim(); continue; }
        response[question.id] = answer;
      }
      const voterKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const voterBytes = await crypto.subtle.sign("HMAC", voterKey, new TextEncoder().encode(`${pollId}:${sessionKey}`));
      const voterHash = [...new Uint8Array(voterBytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      const { error: insertError } = await admin.from("poll_responses").insert({ poll_id: pollId, voter_hash: voterHash, response });
      if (insertError?.code === "23505") return json({ error: "از این مرورگر قبلاً در این نظرسنجی رأی ثبت شده است." }, 409);
      if (insertError) return json({ error: "ثبت رأی انجام نشد." }, 500);
      return json({ ok: true });
    }
    if (!poll.show_results) return json({ error: "نتایج هنوز برای نمایش آماده نیستند." }, 403);
    const [{ data: questions }, { data: options }, { data: responses }] = await Promise.all([
      admin.from("poll_questions").select("id,prompt,question_type,settings,sort_order").eq("poll_id", pollId).order("sort_order"),
      admin.from("poll_options").select("id,question_id,label,sort_order").order("sort_order"),
      admin.from("poll_responses").select("response,submitted_at").eq("poll_id", pollId),
    ]);
    const pollQuestions = questions || [];
    const pollOptions = options || [];
    const votes = responses || [];
    return json({ sampleSize: votes.length, questions: pollQuestions.map((question) => {
      const answers = votes.map((vote) => (vote.response as Record<string, unknown>)[question.id]).filter((answer) => answer !== undefined);
      if (question.question_type === "short_text" || question.question_type === "long_text") return { id: question.id, prompt: question.prompt, type: question.question_type, responses: answers.length };
      const counts = new Map<string, number>();
      for (const answer of answers) for (const value of (Array.isArray(answer) ? answer : [answer])) { const key = String(value); counts.set(key, (counts.get(key) || 0) + 1); }
      const questionOptions = pollOptions.filter((option) => option.question_id === question.id);
      return { id: question.id, prompt: question.prompt, type: question.question_type, total: answers.length, options: questionOptions.map((option) => ({ label: option.label, count: counts.get(option.id) || 0 })).concat(question.question_type === "scale" ? [...counts.entries()].map(([value,count]) => ({label:value,count})) : []) };
    }) });
  }

  if (action === "create") {
    const title = cleanText(input.title, 180);
    const body = cleanText(input.body, 8000);
    const categoryId = cleanText(input.categoryId, 80);
    const shareConsent = input.shareConsent === true;
    const visibility = input.visibility === "public_request" && shareConsent ? "public_request" : "private";
    if (title.length < 4 || body.length < 10) return json({ error: "عنوان باید دست‌کم ۴ و متن پرسش ۱۰ نویسه باشد." }, 400);
    const { data: category } = await admin.from("question_categories").select("id").eq("id", categoryId).eq("active", true).maybeSingle();
    if (!category) return json({ error: "یک موضوع معتبر انتخاب کن." }, 400);
    let createdBy: string | null = null;
    const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (bearer && bearer.split(".").length === 3) {
      const { data: authData } = await admin.auth.getUser(bearer);
      createdBy = authData.user?.id || null;
    }
    const token = randomToken();
    const { data: question, error } = await admin.from("community_questions").insert({
      title, body, category_id: categoryId, visibility, share_consent: visibility === "public_request", created_by: createdBy,
    }).select("id").single();
    if (error || !question) return json({ error: "پرسش ذخیره نشد. کمی بعد دوباره تلاش کن." }, 500);
    const { error: tokenError } = await admin.from("question_private_tokens").insert({ question_id: question.id, token_hash: await digest(token) });
    if (tokenError) {
      await admin.from("community_questions").delete().eq("id", question.id);
      return json({ error: "ساخت کد پیگیری انجام نشد. دوباره تلاش کن." }, 500);
    }
    return json({ id: question.id, token, status: "received" }, 201);
  }

  const token = cleanText(input.token, 64);
  const record = await getQuestionForToken(token);
  if (!record) return json({ error: "کد پیگیری معتبر نیست یا دسترسی آن لغو شده است." }, 404);
  if (action === "lookup") return json(record);

  const body = cleanText(input.body, 8000);
  if (body.length < 1) return json({ error: "پیام خالی است." }, 400);
  const { question } = record;
  const { error } = await admin.from("question_messages").insert({ question_id: question.id, author_kind: "guest", body, is_internal: false });
  if (error) return json({ error: "پیام ثبت نشد. کمی بعد دوباره تلاش کن." }, 500);
  if (["resolved", "closed"].includes(question.status)) {
    await admin.from("community_questions").update({ status: "reopened", resolved_at: null }).eq("id", question.id);
  }
  return json({ ok: true });
});
