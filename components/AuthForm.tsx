"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Flower2, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/components/Providers";

type Mode = "signin" | "signup" | "recover" | "new-password";
const SIGNUP_OTP_LENGTH = 8;
const MIN_SIGNUP_OTP_LENGTH = 6;
const CANONICAL_SITE_URL = "https://farhangnama.vercel.app";

const modeText: Record<Mode, { title: string; eyebrow: string; button: string; note: string }> = {
  signin: {
    title: "خوش برگشتی",
    eyebrow: "به حلقهٔ همراهان فرهنگ‌نما بیا",
    button: "ورود به حساب",
    note: "حساب نداری؟",
  },
  signup: {
    title: "به جمع ما بپیوند",
    eyebrow: "یک حساب بساز و در روایت‌ها سهم داشته باش",
    button: "ساخت حساب",
    note: "از قبل عضو هستی؟",
  },
  recover: {
    title: "بازیابی رمز عبور",
    eyebrow: "پیوند امن بازیابی را برایت می‌فرستیم",
    button: "ارسال پیوند بازیابی",
    note: "رمزت را به یاد آوردی؟",
  },
  "new-password": {
    title: "رمز تازه انتخاب کن",
    eyebrow: "یک رمز تازه برای حساب امن تو",
    button: "ذخیرهٔ رمز تازه",
    note: "",
  },
};

function AuthFormContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useSession();
  const modeParam = params.get("mode");
  const initialMode: Mode =
    modeParam === "signup" ? "signup" :
    modeParam === "new-password" ? "new-password" :
    modeParam === "recover" ? "recover" : "signin";
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [signupCode, setSignupCode] = useState("");
  const [signupCodeSent, setSignupCodeSent] = useState(false);
  const [otpVisualState, setOtpVisualState] = useState<"idle" | "checking" | "verified">("idle");
  const [savedDraftEmail, setSavedDraftEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const draft = window.localStorage.getItem("farhangnama-auth-draft");
      if (draft) {
        setSavedDraftEmail(draft);
        // The confirmation email CTA returns to this device's saved signup draft,
        // so the OTP field is available without putting the email in the URL.
        if (params.get("verify") === "1" && initialMode === "signup") {
          setEmail(draft);
          setSignupCodeSent(true);
          setNotice("برای تکمیل ثبت‌نام، کد یک‌بارمصرف داخل ایمیل را وارد کن.");
        }
      } else if (params.get("verify") === "1" && initialMode === "signup") {
        setNotice("پیش‌نویس ثبت‌نام روی این دستگاه پیدا نشد. برای تأیید کد، با همان دستگاهی که ثبت‌نام را آغاز کردی وارد این صفحه شو.");
      }
    } catch { /* storage unavailable */ }
  }, []);

  useEffect(() => {
    if (mode === "signup" && email.trim()) {
      try { window.localStorage.setItem("farhangnama-auth-draft", email.trim().toLowerCase()); } catch { /* storage unavailable */ }
    }
  }, [email, mode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  if (user && mode !== "new-password") {
    return (
      <div className="auth-card auth-success">
        <span className="auth-icon"><ShieldCheck size={24} /></span>
        <span className="eyebrow">حساب امنِ فرهنگ‌نما</span>
        <h1>تو از همراهان مایی</h1>
        <p>حساب تو با نشانی {user.email} فعال است.</p>
        <Link className="button button-primary full-button" href="/">رفتن به روایت‌ها <ArrowLeft size={17} /></Link>
      </div>
    );
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!supabase) {
      setError("اتصال Supabase تنظیم نشده است. مقدارهای فایل .env.local را بررسی کن.");
      return;
    }
    if (mode === "signup" && !signupCodeSent && !agreed) {
      setError("برای ساخت حساب، پذیرش شرایط استفاده لازم است.");
      return;
    }
    if (mode === "signup" && signupCodeSent && (signupCode.length < MIN_SIGNUP_OTP_LENGTH || signupCode.length > SIGNUP_OTP_LENGTH)) {
      setError("کد ۶ تا ۸ رقمی را وارد کن؛ اگر ایمیل به‌جای کد پیوند تأیید دارد، آن را باز کن و دکمهٔ بررسی وضعیت را بزن.");
      return;
    }
    if (((mode === "signup" && !signupCodeSent) || mode === "new-password") && password.length < 8) {
      setError("رمز عبور باید دست‌کم ۸ نویسه داشته باشد.");
      return;
    }
    if (((mode === "signup" && !signupCodeSent) || mode === "new-password") && password !== confirm) {
      setError("تکرار رمز عبور با رمز واردشده یکی نیست.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup" && signupCodeSent) {
        setOtpVisualState("checking");
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(),
          token: signupCode.trim(),
          type: "signup",
        });
        if (verifyError) {
          const verifyMessage = (verifyError.message + " " + ("code" in verifyError ? String(verifyError.code) : "")).toLowerCase();
          // Some mailbox security scanners consume confirmation links before the user opens the email.
          // If that already confirmed the account, authenticate with the password the user supplied at signup.
          if ((verifyMessage.includes("otp_expired") || verifyMessage.includes("token has expired") || verifyMessage.includes("invalid")) && password.length >= 8) {
            const { error: passwordError } = await supabase.auth.signInWithPassword({
              email: email.trim().toLowerCase(),
              password,
            });
            if (!passwordError) {
              setOtpVisualState("verified");
              await new Promise((resolve) => window.setTimeout(resolve, 900));
              try { window.localStorage.removeItem("farhangnama-auth-draft"); } catch { /* storage unavailable */ }
              router.replace("/");
              router.refresh();
              return;
            }
          }
          throw verifyError;
        }
        setOtpVisualState("verified");
        await new Promise((resolve) => window.setTimeout(resolve, 1250));
        try { window.localStorage.removeItem("farhangnama-auth-draft"); } catch { /* storage unavailable */ }
        router.replace("/");
        router.refresh();
      } else if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: { display_name: name.trim() },
            emailRedirectTo: CANONICAL_SITE_URL + "/login",
          },
        });
        if (authError) throw authError;
        if (data.session) {
          try { window.localStorage.removeItem("farhangnama-auth-draft"); } catch { /* storage unavailable */ }
          router.replace("/");
          router.refresh();
        } else if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setError("این ایمیل قبلاً در فرهنگ‌نما ثبت شده است. وارد حساب شو یا از بازیابی رمز عبور استفاده کن.");
        } else {
          setSignupCodeSent(true);
          setResendCooldown(60);
          setNotice("درخواست ارسال کد ثبت شد. ممکن است رسیدن ایمیل کمی زمان ببرد؛ آخرین کد دریافتی را وارد کن و چند بار پشت سر هم درخواست تازه نده.");
        }
      } else if (mode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (authError) {
          const message = (authError.message + " " + ("code" in authError ? String(authError.code) : "")).toLowerCase();
          if (message.includes("email_not_confirmed") || message.includes("email not confirmed")) {
            setNeedsEmailConfirmation(true);
          }
          throw authError;
        }
        setNeedsEmailConfirmation(false);
        router.replace("/");
        router.refresh();
      } else if (mode === "recover") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(
          email.trim().toLowerCase(),
          { redirectTo: CANONICAL_SITE_URL + "/login?mode=new-password" },
        );
        if (authError) throw authError;
        setNotice("اگر این ایمیل در فرهنگ‌نما حساب داشته باشد، پیوند بازیابی برایش فرستاده می‌شود.");
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setNotice("رمز تازه ذخیره شد؛ حساب تو دوباره در دسترس است.");
        router.push("/profile");
      }
    } catch (caught) {
      setOtpVisualState("idle");
      const authDetails = caught && typeof caught === "object" ? caught as { message?: unknown; code?: unknown } : {};
      const authFailure = (String(authDetails.code || "") + " " + String(authDetails.message || "")).toLowerCase();
      if (mode === "signup" && signupCodeSent && (authFailure.includes("otp_expired") || authFailure.includes("token has expired"))) {
        setError("سرور کد را منقضی یا مصرف‌شده تشخیص داد. ممکن است سامانهٔ امنیتی ایمیل پیوند تأیید را پیش از تو باز کرده باشد. دکمهٔ «بررسی وضعیت» را بزن؛ اگر حساب هنوز تأیید نشده بود، کد تازه درخواست کن.");
      } else {
        setError(getAuthErrorMessage(caught, mode));
      }
    } finally {
      setBusy(false);
    }
  };

  const resendSignupCode = async () => {
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("در حال ارسال درخواست به سرویس ایمیل…");
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: CANONICAL_SITE_URL + "/login" },
      });
      if (resendError) throw resendError;
      setResendCooldown(60);
      setNotice("درخواست ارسال مجدد پذیرفته شد. آخرین ایمیل را بررسی کن؛ کدهای قبلی ممکن است دیگر معتبر نباشند.");
    } catch (caught) {
      setResendCooldown(0);
      setError(getAuthErrorMessage(caught, "signup"));
    } finally {
      setBusy(false);
    }
  };

  const resendSigninConfirmation = async () => {
    if (!supabase || !email.trim()) return;
    setBusy(true);
    setError("");
    setNotice("در حال ارسال درخواست به سرویس ایمیل…");
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: CANONICAL_SITE_URL + "/login" },
      });
      if (resendError) throw resendError;
      setResendCooldown(60);
      setNotice("درخواست ارسال مجدد پذیرفته شد. اگر نشانی ایمیل درست و فعال باشد، پیام به آن ارسال می‌شود؛ پوشهٔ هرزنامه را هم بررسی کن.");
    } catch (caught) {
      setResendCooldown(0);
      setError(getAuthErrorMessage(caught, "signin"));
    } finally {
      setBusy(false);
    }
  };

  const checkSignupVerification = async () => {
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (data.session?.user) {
        router.replace("/");
        router.refresh();
        return;
      }
      // If an email security scanner already consumed the confirmation link,
      // the account may be confirmed even though this browser has no session yet.
      if (password.length >= 8) {
        const { error: passwordError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (!passwordError) {
          router.replace("/");
          router.refresh();
          return;
        }
        const passwordMessage = (passwordError.message + " " + ("code" in passwordError ? String(passwordError.code) : "")).toLowerCase();
        if (passwordMessage.includes("email_not_confirmed") || passwordMessage.includes("email not confirmed")) {
          setNotice("حساب هنوز تأیید نشده است. اگر کد را درست وارد کرده‌ای اما سرور آن را منقضی می‌داند، ممکن است سامانهٔ امنیتی ایمیل پیوند تأیید را پیش از تو باز کرده باشد. آخرین کد را دوباره درخواست کن و فقط کد را وارد کن.");
          return;
        }
      }
      setNotice("هنوز نشست تأییدشده‌ای در این مرورگر پیدا نشد. اگر پیوند تأیید را باز کرده‌ای، دوباره بررسی کن؛ در غیر این صورت آخرین کد ایمیل را وارد کن.");
    } catch (caught) {
      setError(getAuthErrorMessage(caught, "signup"));
    } finally {
      setBusy(false);
    }
  };

  const text = mode === "signup" && signupCodeSent
    ? { title: "ایمیلت را تأیید کن", eyebrow: "پیام تأیید برای " + email, button: "تأیید کد هشت‌رقمی", note: "" }
    : modeText[mode];

  return (
    <div className="auth-card">
      <span className="auth-icon"><Flower2 size={25} /></span>
      <span className="eyebrow">{text.eyebrow}</span>
      <h1>{text.title}</h1>
      <p className="auth-intro">{signupCodeSent ? "ایمیل را بررسی کن؛ پیوند تأیید را باز کن یا اگر کد هشت‌رقمی دریافت کردی، آن را در کادر وارد کن." : "برای نظر دادن، همراهی مالی و نگه‌داشتن خاطره‌ها، حساب خودت را داشته باش."}</p>
      <section className={"auth-progress auth-progress-" + mode}>
        <div className="auth-progress-heading"><span>وضعیت مسیر</span><strong>{mode === "signin" ? "ورود به حساب" : mode === "recover" ? "بازیابی دسترسی" : mode === "new-password" ? "انتخاب رمز تازه" : signupCodeSent ? "در انتظار تأیید ایمیل" : "تکمیل اطلاعات حساب"}</strong></div>
        <div className="auth-progress-track" role="progressbar" aria-valuenow={mode === "signin" ? 100 : mode === "recover" ? 45 : mode === "new-password" ? 85 : signupCodeSent ? 78 : 32} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: (mode === "signin" ? 100 : mode === "recover" ? 45 : mode === "new-password" ? 85 : signupCodeSent ? 78 : 32) + "%" }} />
        </div>
        <div className="auth-progress-steps"><span className={mode === "signup" ? "active" : ""}>اطلاعات</span><span className={signupCodeSent ? "active" : ""}>تأیید ایمیل</span><span className={mode === "signin" || mode === "new-password" ? "active" : ""}>دسترسی</span></div>
      </section>
      {savedDraftEmail && mode !== "signup" && mode !== "recover" && (
        <div className="auth-resume-card"><div><strong>پیش‌نویس ثبت‌نام روی این دستگاه</strong><small dir="ltr">{savedDraftEmail}</small><small>برای ادامه، همان ایمیل را وارد کن؛ رمز را دوباره خودت بنویس.</small></div><button type="button" className="text-link" onClick={() => { setEmail(savedDraftEmail); setMode("signup"); setSignupCodeSent(false); setPassword(""); setConfirm(""); setError(""); setNotice(""); }}>ادامهٔ ثبت‌نام</button></div>
      )}

      {!supabaseConfigured && (
        <div className="notice notice-info">
          برای ورود واقعی باید متغیرهای Supabase در محیط برنامه تنظیم شوند. در حالت پیش‌نمایش، امکان ثبت حساب وجود ندارد.
        </div>
      )}
      {notice && <div className="notice notice-success">{notice}</div>}
      {error && <div className="notice notice-error">{error}</div>}
      {needsEmailConfirmation && mode === "signin" && (
        <div className="notice notice-info">
          <strong>ایمیل این حساب هنوز تأیید نشده است.</strong>
          <p>اگر نشانی ایمیل را درست وارد کرده‌ای، دوباره ایمیل تأیید را درخواست کن. اگر پیام برگشتی با خطای 550 5.1.1 گرفته‌ای، صندوق ایمیل مقصد وجود ندارد یا نشانی اشتباه است؛ ایمیل صحیح و قابل‌دسترسی را وارد کن و با همان نشانی حساب تازه بساز.</p>
          <button className="text-link signup-resend" type="button" disabled={busy || !email.trim() || resendCooldown > 0} onClick={() => void resendSigninConfirmation()}>
            {resendCooldown > 0 ? "ارسال دوباره پس از " + resendCooldown + " ثانیه" : "ارسال دوبارهٔ ایمیل تأیید"}
          </button>
          <button className="text-link signup-resend" type="button" disabled={busy} onClick={() => {
            setMode("signup");
            setNeedsEmailConfirmation(false);
            setPassword("");
            setConfirm("");
            setNotice("");
            setError("");
          }}>
            ساخت حساب با نشانی ایمیل صحیح
          </button>
        </div>
      )}

      <form className="auth-form" onSubmit={submit}>
        {mode === "signup" && !signupCodeSent && (
          <label className="field">
            <span>نامی که در روایت‌ها دیده می‌شود</span>
            <span className="input-shell"><UserRound size={17} /><input required maxLength={60} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="مثلاً مامد" /></span>
          </label>
        )}
        {mode !== "new-password" && (
          <label className="field">
            <span>نشانی ایمیل</span>
            <span className="input-shell"><Mail size={17} /><input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} readOnly={mode === "signup" && signupCodeSent} dir="ltr" placeholder="name@example.com" /></span>
          </label>
        )}
        {mode !== "recover" && !(mode === "signup" && signupCodeSent) && (
          <label className="field">
            <span>رمز عبور</span>
            <span className="input-shell">
              <KeyRound size={17} />
              <input
                required
                minLength={mode === "signup" || mode === "new-password" ? 8 : 1}
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "signup" || mode === "new-password" ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                dir="ltr"
                placeholder={mode === "signup" || mode === "new-password" ? "دست‌کم ۸ نویسه" : "رمز عبورت"}
              />
              <button className="field-icon-button" type="button" aria-label={showPassword ? "پنهان کردن رمز" : "نمایش رمز"} onClick={() => setShowPassword((value) => !value)}>
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
        )}
        {mode === "signup" && signupCodeSent && (
          <div className={"field signup-code-field otp-verification " + (otpVisualState !== "idle" ? "is-" + otpVisualState : "")}>
            <label htmlFor="signup-otp-input">کد ۶ تا ۸ رقمی ارسال‌شده به ایمیلت را وارد کن</label>
            <div className="otp-stage" dir="ltr">
              <div className="otp-slots" aria-hidden="true">
                {Array.from({ length: SIGNUP_OTP_LENGTH }, (_, index) => (
                  <span key={index} className={"otp-slot " + (signupCode[index] ? "has-digit" : "") + (index === signupCode.length && otpVisualState === "idle" ? " is-current" : "")}>{signupCode[index] || ""}</span>
                ))}
              </div>
              <input id="signup-otp-input" className="otp-real-input" autoFocus type="text" inputMode="numeric" autoComplete="one-time-code" pattern={`[0-9]{${MIN_SIGNUP_OTP_LENGTH},${SIGNUP_OTP_LENGTH}}`} maxLength={SIGNUP_OTP_LENGTH} value={signupCode} onChange={(event) => { setSignupCode(normalizeOtp(event.target.value)); setOtpVisualState("idle"); }} dir="ltr" aria-label="کد تأیید ۶ تا ۸ رقمی" />
              {otpVisualState !== "idle" && <div className="otp-animation" aria-live="polite">
                <div className="otp-orbit"><span className="otp-check">{otpVisualState === "verified" ? "✓" : "…"}</span></div>
                <strong>{otpVisualState === "verified" ? "تأیید با موفقیت انجام شد" : "در حال بررسی کد…"}</strong>
              </div>}
            </div>
            <span className="otp-helper">{otpVisualState === "verified" ? "حساب تو آماده است" : otpVisualState === "checking" ? "در حال ارتباط امن با فرهنگ‌نما" : "هر خانه یک رقم؛ می‌توانی کد را یک‌جا هم جای‌گذاری کنی."}</span>
          </div>
        )}
        {((mode === "signup" && !signupCodeSent) || mode === "new-password") && (
          <>
            {mode === "signup" && (
              <>
                <label className="field">
                  <span>تکرار رمز عبور</span>
                  <span className="input-shell"><KeyRound size={17} /><input required type={showPassword ? "text" : "password"} minLength={8} value={confirm} onChange={(event) => setConfirm(event.target.value)} dir="ltr" placeholder="رمز را دوباره بنویس" /></span>
                </label>
                <label className="terms-row">
                  <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
                  <span>با <a href="#terms">شرایط استفاده و احترام به هم‌محله‌ای‌ها</a> موافقم.</span>
                </label>
              </>
            )}
            {mode === "new-password" && (
              <label className="field">
                <span>تکرار رمز تازه</span>
                <span className="input-shell"><KeyRound size={17} /><input required type={showPassword ? "text" : "password"} minLength={8} value={confirm} onChange={(event) => setConfirm(event.target.value)} dir="ltr" placeholder="رمز را دوباره بنویس" /></span>
              </label>
            )}
          </>
        )}
        {mode === "signin" && (
          <button className="text-link forgot-link" type="button" onClick={() => { setMode("recover"); setError(""); setNotice(""); }}>
            رمز را فراموش کرده‌ام
          </button>
        )}
        <button className="button button-primary full-button" type="submit" disabled={busy || !supabaseConfigured}>
          {busy ? <span className="spinner" /> : text.button}
          {!busy && <ArrowLeft size={17} />}
        </button>
        {mode === "signup" && signupCodeSent && (
          <>
            <button className="text-link signup-resend" type="button" disabled={busy || resendCooldown > 0} onClick={() => void resendSignupCode()}>
              {resendCooldown > 0 ? "ارسال دوباره پس از " + resendCooldown + " ثانیه" : "ارسال دوبارهٔ ایمیل تأیید"}
            </button>
            <button className="text-link signup-resend" type="button" disabled={busy} onClick={() => void checkSignupVerification()}>
              ایمیلم را تأیید کرده‌ام؛ بررسی وضعیت
            </button>
            <button className="text-link signup-resend" type="button" disabled={busy} onClick={() => {
              setSignupCodeSent(false);
              setSignupCode("");
              setPassword("");
              setConfirm("");
              setMode("signup");
              setNotice("");
              setError("");
            }}>
              شروع دوبارهٔ ثبت‌نام
            </button>
          </>
        )}
      </form>

      {mode === "signup" && signupCodeSent ? (
        <div className="auth-switch">
          <button className="text-link" type="button" onClick={() => { setSignupCodeSent(false); setSignupCode(""); setNotice(""); setError(""); }}>
            اصلاح ایمیل
          </button>
        </div>
      ) : mode !== "new-password" && (
        <div className="auth-switch">
          <span>{text.note}</span>
          <button className="text-link" type="button" onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setSignupCodeSent(false);
            setSignupCode("");
            setNeedsEmailConfirmation(false);
            setNotice("");
            setError("");
          }}>
            {mode === "signin" ? "عضویت رایگان" : "ورود"}
          </button>
          {mode === "recover" && <button className="text-link" type="button" onClick={() => setMode("signin")}>بازگشت به ورود</button>}
        </div>
      )}
      <p className="auth-footnote"><ShieldCheck size={14} /> اطلاعات حساب با سیاست‌های امن Supabase محافظت می‌شود.</p>
    </div>
  );
}

export function AuthForm() {
  return (
    <Suspense fallback={<div className="auth-card auth-loading"><span className="spinner" /></div>}>
      <AuthFormContent />
    </Suspense>
  );
}

function getAuthErrorMessage(error: unknown, mode: Mode) {
  const details = error && typeof error === "object"
    ? error as { message?: unknown; code?: unknown; status?: unknown }
    : {};
  const message = typeof details.message === "string" ? details.message : "خطای پیش‌بینی‌نشده‌ای رخ داد.";
  const code = typeof details.code === "string" ? details.code : "";
  const normalized = (code + " " + message).toLowerCase();

  if (normalized.includes("email_address_not_authorized")) {
    return "ارسال ایمیل از طرف سرویس پیش‌فرض Supabase برای این نشانی مجاز نیست. برای ارسال به همهٔ کاربران باید SMTP اختصاصی در تنظیمات احراز هویت فعال شود.";
  }
  if (normalized.includes("over_email_send_rate_limit") || normalized.includes("email rate limit exceeded") || details.status === 429) {
    return "محدودیت ارسال ایمیل Supabase فعال شده است. کمی بعد دوباره تلاش کن؛ برای ارسال پایدار به کاربران باید SMTP اختصاصی تنظیم شود.";
  }
  if (normalized.includes("redirect") && (normalized.includes("not allowed") || normalized.includes("allow list"))) {
    return "نشانی بازگشت پس از تأیید در فهرست مجاز Supabase نیست. نشانی اصلی سایت را در تنظیمات URL احراز هویت مجاز کن.";
  }
  if (normalized.includes("invalid login") || normalized.includes("invalid_credentials")) {
    return "ایمیل یا رمز عبور درست نیست.";
  }
  if (normalized.includes("already registered") || normalized.includes("user_already_exists")) {
    return "این ایمیل قبلاً حساب ساخته است؛ وارد شو.";
  }
  if (normalized.includes("otp") || normalized.includes("token") || normalized.includes("expired")) {
    return "کد تأیید نادرست است یا اعتبارش تمام شده؛ آخرین ایمیل را بررسی کن و در صورت نیاز ایمیل تازه بفرست.";
  }
  if (normalized.includes("email not confirmed") || normalized.includes("email_not_confirmed")) {
    return "ایمیل این حساب هنوز تأیید نشده است. ارسال دوباره را امتحان کن؛ اگر ایمیل برگشتی می‌گوید نشانی وجود ندارد، باید با نشانی صحیح حساب بسازی.";
  }
  if (mode === "signup" && (normalized.includes("smtp") || normalized.includes("email provider") || normalized.includes("sending"))) {
    return "ارسال ایمیل انجام نشد: " + message;
  }
  return message;
}

function normalizeOtp(value: string) {
  const persianNormalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
  const arabicNormalized = persianNormalized.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  return arabicNormalized.replace(/\D/g, "").slice(0, SIGNUP_OTP_LENGTH);
}
