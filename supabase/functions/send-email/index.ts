import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";

type EmailUser = {
  email?: string;
  new_email?: string;
  user_metadata?: Record<string, unknown>;
};

type EmailData = {
  token?: string;
  token_hash?: string;
  token_new?: string;
  token_hash_new?: string;
  redirect_to?: string;
  email_action_type?: string;
  site_url?: string;
  old_email?: string;
  new_email?: string;
};

type AuthEmailEvent = {
  user: EmailUser;
  email_data: EmailData;
};

type MailTarget = {
  email: string;
  token: string;
  tokenHash: string;
  redirectTo?: string;
  label?: string;
};

type Provider = "resend" | "brevo";

const PROJECT_URL =
  Deno.env.get("SUPABASE_URL") ??
  "https://pyuujyygzdrtckmravea.supabase.co";
const SITE_URL =
  Deno.env.get("SITE_URL") ?? "https://farhangnama.vercel.app";
const PROVIDER_TIMEOUT_MS = 1800;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char];
  });
}

function validEmail(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 320 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function safeRedirect(value?: string): string {
  try {
    const candidate = new URL(value || SITE_URL);
    const canonical = new URL(SITE_URL);
    return candidate.origin === canonical.origin
      ? candidate.toString()
      : SITE_URL;
  } catch {
    return SITE_URL;
  }
}

function verificationUrl(
  tokenHash: string,
  actionType: string,
  redirectTo?: string,
): string {
  const url = new URL("/auth/v1/verify", PROJECT_URL);
  url.searchParams.set("token", tokenHash);
  url.searchParams.set("type", actionType);
  url.searchParams.set("redirect_to", safeRedirect(redirectTo));
  return url.toString();
}

function getTargets(event: AuthEmailEvent): MailTarget[] {
  const user = event.user ?? {};
  const data = event.email_data ?? {};
  const action = data.email_action_type ?? "signup";

  if (
    action === "email_change" &&
    data.token_hash_new &&
    data.token &&
    validEmail(user.email) &&
    data.token_hash &&
    data.token_new &&
    validEmail(user.new_email)
  ) {
    return [
      {
        email: user.email,
        token: data.token,
        tokenHash: data.token_hash_new,
        redirectTo: data.redirect_to,
        label: "نشانی فعلی",
      },
      {
        email: user.new_email,
        token: data.token_new,
        tokenHash: data.token_hash,
        redirectTo: data.redirect_to,
        label: "نشانی تازه",
      },
    ];
  }

  const recipient = action === "email_change"
    ? (user.new_email || data.new_email || user.email)
    : user.email;

  const token = data.token_new || data.token || "";
  const tokenHash = data.token_hash || data.token_hash_new || "";

  if (!validEmail(recipient)) return [];
  return [{ email: recipient, token, tokenHash, redirectTo: data.redirect_to }];
}

function subjectFor(action: string): string {
  switch (action) {
    case "signup":
    case "invite":
    case "email":
      return "کد تأیید فرهنگ‌نما";
    case "magiclink":
      return "کد ورود فرهنگ‌نما";
    case "recovery":
      return "کد بازیابی فرهنگ‌نما";
    case "email_change":
      return "تأیید تغییر ایمیل فرهنگ‌نما";
    case "reauthentication":
      return "کد امنیتی فرهنگ‌نما";
    default:
      return "اعلان امنیتی فرهنگ‌نما";
  }
}

function htmlFor(
  action: string,
  token: string,
  link: string,
): string {
  const title = subjectFor(action);
  const intro = token
    ? "برای ادامه، کد یک‌بارمصرف زیر را در فرهنگ‌نما وارد کن."
    : "یک درخواست امنیتی برای حساب فرهنگ‌نمای تو ثبت شده است.";
  const codeBlock = token
    ? '<div dir="ltr" style="margin:22px 0;padding:19px 12px;border:1px solid #dce5ef;border-radius:13px;background:#f5f8fc;text-align:center;font-family:Arial,sans-serif;font-size:32px;font-weight:800;letter-spacing:8px;color:#15365a;user-select:all;-webkit-user-select:all;">' +
      escapeHtml(token) + "</div>" +
      '<p style="margin:0 0 18px;font-size:12px;line-height:2;color:#64748b;">کد را می‌توانی انتخاب و کپی کنی. آن را در اختیار هیچ‌کس نگذار.</p>'
    : "";
  const button = link
    ? '<div style="text-align:center;margin:24px 0;"><a href="' +
      escapeHtml(link) +
      '" style="display:inline-block;padding:13px 24px;border-radius:10px;background:#17365d;color:#fff;text-decoration:none;font-size:14px;font-weight:700;">تکمیل امن درخواست</a></div>'
    : "";
  const manualLink = token && (action === "signup" || action === "invite" || action === "email")
    ? '<p style="margin:0 0 16px;font-size:12px;line-height:2;color:#64748b;">برای وارد کردن دستی کد: <a href="' +
      escapeHtml(SITE_URL + "/login?mode=signup&verify=1") +
      '" style="color:#176b82;">ورود به صفحهٔ تأیید فرهنگ‌نما</a></p>'
    : "";

  return '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>' +
    escapeHtml(title) +
    '</title></head><body style="margin:0;padding:28px 12px;background:#f3f5f8;color:#172033;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e5e9f0;border-radius:16px;overflow:hidden;">' +
    '<tr><td style="padding:26px 24px 10px;text-align:center;"><div style="font-size:25px;font-weight:800;color:#14243d;">فرهنگ‌نما</div><div style="margin-top:7px;font-size:12px;color:#64748b;">پیام امنیتی حساب</div></td></tr>' +
    '<tr><td style="padding:18px 26px 28px;"><h1 style="margin:0 0 10px;font-size:20px;line-height:1.8;color:#14243d;">' +
    escapeHtml(title) +
    '</h1><p style="margin:0;font-size:14px;line-height:2;color:#475569;">' +
    intro +
    "</p>" + codeBlock + button + manualLink +
    '<p style="margin:0;font-size:12px;line-height:2;color:#64748b;">نشانی رسمی سایت: <a href="' +
    escapeHtml(SITE_URL) +
    '" style="color:#176b82;">فرهنگ‌نما</a></p>' +
    '<p style="margin:18px 0 0;font-size:11px;line-height:1.9;color:#94a3b8;">اگر این درخواست از طرف تو نبوده، این پیام را نادیده بگیر و کد را با کسی به اشتراک نگذار.</p></td></tr>' +
    "</table></body></html>";
}

function textFor(token: string, link: string): string {
  const lines = [
    "فرهنگ‌نما",
    "پیام امنیتی حساب",
    token ? "کد یک‌بارمصرف: " + token : "",
    token ? "کد را در اختیار هیچ‌کس نگذار." : "",
    link ? "پیوند امن: " + link : "",
    "سایت: " + SITE_URL,
  ];
  return lines.filter(Boolean).join("\n");
}

function senderParts(raw: string): { email: string; name: string } | null {
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  const email = match ? match[2].trim() : raw.trim();
  const name = match?.[1]?.trim() ||
    Deno.env.get("EMAIL_FROM_NAME") ||
    "فرهنگ‌نما";
  return validEmail(email) ? { email, name } : null;
}

async function digestKey(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    PROVIDER_TIMEOUT_MS,
  );
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendWithResend(
  apiKey: string,
  from: string,
  target: MailTarget,
  subject: string,
  html: string,
  textBody: string,
  idempotencyKey: string,
): Promise<void> {
  const response = await fetchWithTimeout(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        authorization: "Bearer " + apiKey,
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [target.email],
        subject,
        html,
        text: textBody,
      }),
    },
  );
  if (!response.ok) {
    throw new Error("resend_http_" + response.status);
  }
}

async function sendWithBrevo(
  apiKey: string,
  sender: { email: string; name: string },
  target: MailTarget,
  subject: string,
  html: string,
  textBody: string,
  idempotencyKey: string,
): Promise<void> {
  const response = await fetchWithTimeout(
    "https://api.brevo.com/v3/smtp/email",
    {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: target.email }],
        subject,
        htmlContent: html,
        textContent: textBody,
        headers: {
          "X-Entity-Ref-ID": idempotencyKey.slice(0, 40),
        },
      }),
    },
  );
  if (!response.ok) {
    throw new Error("brevo_http_" + response.status);
  }
}

async function deliver(
  target: MailTarget,
  action: string,
  hookId: string,
  index: number,
): Promise<Provider> {
  const rawFrom = Deno.env.get("EMAIL_FROM") ?? "";
  const sender = senderParts(rawFrom);
  if (!sender) throw new Error("sender_not_configured");

  const token = /^\d{6,10}$/.test(target.token) ? target.token : "";
  const link = target.tokenHash
    ? verificationUrl(target.tokenHash, action, target.redirectTo)
    : "";
  const subject = subjectFor(action);
  const html = htmlFor(action, token, link);
  const textBody = textFor(token, link);
  const idempotencyKey = "farhangnama-" +
    await digestKey(hookId + ":" + String(index));

  const providers: Array<{
    name: Provider;
    run: () => Promise<void>;
  }> = [];

  const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const brevoKey = Deno.env.get("BREVO_API_KEY") ?? "";

  if (resendKey) {
    providers.push({
      name: "resend",
      run: () => sendWithResend(
        resendKey,
        rawFrom,
        target,
        subject,
        html,
        textBody,
        idempotencyKey,
      ),
    });
  }
  if (brevoKey) {
    providers.push({
      name: "brevo",
      run: () => sendWithBrevo(
        brevoKey,
        sender,
        target,
        subject,
        html,
        textBody,
        idempotencyKey,
      ),
    });
  }

  if (providers.length === 0) throw new Error("provider_not_configured");

  const failures: string[] = [];
  for (const provider of providers) {
    try {
      await provider.run();
      console.info(JSON.stringify({
        event: "auth_email_accepted",
        provider: provider.name,
        action,
        targetIndex: index,
      }));
      return provider.name;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "provider_error";
      failures.push(provider.name + ":" + reason);
      console.warn(JSON.stringify({
        event: "auth_email_provider_failed",
        provider: provider.name,
        reason,
        action,
        targetIndex: index,
      }));
    }
  }

  throw new Error(failures.join(",") || "all_providers_failed");
}

Deno.serve(async (req: Request) => {
  if (req.method === "GET") {
    const hookSecret = Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "";
    const from = Deno.env.get("EMAIL_FROM") ?? "";
    const configurationPresent = Boolean(
      hookSecret &&
      senderParts(from) &&
      (Deno.env.get("RESEND_API_KEY") || Deno.env.get("BREVO_API_KEY")),
    );
    return json({
      status: "healthy",
      configurationPresent,
      note: "Presence of settings only; actual provider acceptance and inbox delivery require a real test.",
      configured: {
        hookSecret: Boolean(hookSecret),
        sender: Boolean(senderParts(from)),
        primaryProvider: Boolean(Deno.env.get("RESEND_API_KEY")),
        fallbackProvider: Boolean(Deno.env.get("BREVO_API_KEY")),
      },
    });
  }

  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  const rawSecret = Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "";
  if (!rawSecret) {
    console.error("send_email_hook_secret_missing");
    return json({ error: "hook_not_configured" }, 503);
  }

  const payload = await req.text();
  if (payload.length > 20000) {
    return json({ error: "payload_too_large" }, 413);
  }

  let event: AuthEmailEvent;
  try {
    const secret = rawSecret.replace(/^v1,whsec_/, "");
    const webhook = new Webhook(secret);
    event = webhook.verify(
      payload,
      Object.fromEntries(req.headers),
    ) as AuthEmailEvent;
  } catch {
    console.warn("send_email_hook_signature_invalid");
    return json({ error: "invalid_hook_signature" }, 401);
  }

  const hookId = req.headers.get("webhook-id") || "";
  const action = event.email_data?.email_action_type || "signup";
  const targets = getTargets(event);

  if (targets.length === 0) {
    console.error(JSON.stringify({
      event: "auth_email_invalid_recipient",
      action,
    }));
    return json({ error: "invalid_email_payload" }, 400);
  }

  try {
    for (let index = 0; index < targets.length; index += 1) {
      await deliver(targets[index], action, hookId, index);
    }
    return new Response(null, {
      status: 200,
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "delivery_failed";
    console.error(JSON.stringify({
      event: "auth_email_delivery_failed",
      action,
      reason,
    }));
    return json({ error: "email_delivery_failed" }, 502);
  }
});
