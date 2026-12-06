"use client";

import { ArrowLeft, Check, Copy, HeartHandshake, LockKeyhole, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";
import type { SiteSettings } from "@/lib/types";
import { getBankCardTheme } from "@/lib/bank-card-design";
import Link from "next/link";

const suggestedAmounts = [50000, 100000, 250000, 500000];
const persianNumber = new Intl.NumberFormat("fa-IR");

export function DonationSheet({
  open,
  onClose,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  settings: SiteSettings | null;
}) {
  const { user, profile } = useSession();
  const [amount, setAmount] = useState(100000);
  const [customAmount, setCustomAmount] = useState("");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  if (!open) return null;

  const selectedAmount = customAmount ? Number(customAmount.replace(/[^\d]/g, "")) : amount;
  const card = settings?.card_number?.replace(/\s/g, "") || "";

  const copyCard = async () => {
    if (!card) return;
    await navigator.clipboard.writeText(card);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const submit = async () => {
    setError("");
    if (!user) {
      setError("برای ثبت حمایت، اول وارد حساب خودت شو.");
      return;
    }
    if (!supabase) {
      setError("اتصال پایگاه داده آماده نیست.");
      return;
    }
    if (!Number.isFinite(selectedAmount) || selectedAmount < 1000) {
      setError("مبلغ حمایت باید دست‌کم ۱٬۰۰۰ تومان باشد.");
      return;
    }
    setBusy(true);
    const { error: insertError } = await supabase.from("support_requests").insert({
      user_id: user.id,
      amount_toman: selectedAmount,
      donor_name: profile?.display_name || user.email,
      message: message.trim(),
      transfer_reference: reference.trim(),
    });
    setBusy(false);
    if (insertError) {
      setError("ثبت درخواست انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.");
      return;
    }
    setDone(true);
  };

  return (
    <div className="modal-scrim" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="donation-sheet modal-panel" role="dialog" aria-modal="true" aria-labelledby="donation-title">
        <button className="modal-close icon-button" type="button" aria-label="بستن" onClick={onClose}><X size={18} /></button>
        <span className="modal-kicker"><HeartHandshake size={15} /> حمایت از برنامه‌ها و کارهای فرهنگی</span>
        {done ? (
          <div className="donation-success">
            <span className="success-orb"><Check size={30} /></span>
            <h2 id="donation-title">دستت گرم، همراهِ خوب</h2>
            <p>درخواست حمایتت ثبت شد. پس از بررسی، وضعیت آن در حساب کاربری‌ات به‌روز می‌شود.</p>
            <button className="button button-primary" type="button" onClick={onClose}>تمام شد <ArrowLeft size={17} /></button>
          </div>
        ) : (
          <>
            <h2 id="donation-title">با همراهی تو، کار فرهنگی ادامه پیدا می‌کند</h2>
            <p className="donation-lede">{settings?.donation_message || "هر همراهی، به یک قدم تازه در محله تبدیل می‌شود."}</p>
            <div className={"transfer-card bank-theme-"+getBankCardTheme(settings?.bank_name)}>
              <div className="transfer-card-top"><span className="bank-chip">{settings?.bank_name || "اطلاعات پرداخت"}</span><span>انتقال امنِ کارت‌به‌کارت</span></div>
              <div className="card-number-row">
                <strong dir="ltr">{card ? card.replace(/(\d{4})(?=\d)/g, "$1  ") : "شماره کارت را مدیر تنظیم می‌کند"}</strong>
                {card && <button className="copy-button" type="button" onClick={() => void copyCard()} aria-label="کپی شماره کارت">{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "کپی شد" : "کپی"}</button>}
              </div>
              <div className="transfer-meta">
                <span>به نام <b>{settings?.card_holder || "هنوز تنظیم نشده"}</b></span>
                {settings?.iban && <span>شبا <b dir="ltr">{settings.iban}</b></span>}
              </div>
            </div>

            {!user ? (
              <div className="support-login-card">
                <span className="lock-icon"><LockKeyhole size={22} /></span>
                <strong>شماره کارت را دیدی؟</strong>
                <p>می‌توانی انتقال را انجام بدهی. برای ثبت مبلغ و شماره پیگیری و دیدن وضعیت حمایت، وارد حساب شو.</p>
                <Link className="button button-primary full-button" href="/login?mode=signup" onClick={onClose}>ورود یا عضویت <ArrowLeft size={17} /></Link>
              </div>
            ) : (
              <div className="donation-content">
                <div className="amount-label">مبلغِ همراهی <span>تومان</span></div>
                <div className="amount-grid">
                  {suggestedAmounts.map((value) => (
                    <button
                      className={"amount-chip" + (!customAmount && amount === value ? " selected" : "")}
                      key={value}
                      type="button"
                      onClick={() => { setAmount(value); setCustomAmount(""); }}
                    >
                      {persianNumber.format(value)}
                    </button>
                  ))}
                </div>
                <label className="field">
                  <span>یا مبلغ دلخواه را وارد کن</span>
                  <span className="input-shell"><Sparkles size={16} /><input inputMode="numeric" value={customAmount} onChange={(event) => setCustomAmount(event.target.value.replace(/[^\d]/g, ""))} placeholder="مثلاً ۱۵۰۰۰۰" /></span>
                </label>
                <label className="field">
                  <span>شماره پیگیری (پس از انتقال)</span>
                  <span className="input-shell"><input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="اختیاری؛ بعداً هم می‌توانی ثبت کنی" /></span>
                </label>
                <label className="field">
                  <span>پیام همراهی <small>اختیاری</small></span>
                  <span className="input-shell textarea-shell"><textarea maxLength={180} rows={2} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="اگر دوست داری، یک پیام کوتاه بگذار..." /></span>
                </label>
                {error && <div className="notice notice-error">{error}</div>}
                <button className="button button-primary full-button donation-submit" type="button" disabled={busy || !card} onClick={() => void submit()}>
                  {busy ? <span className="spinner" /> : <>ثبت درخواست حمایتِ {persianNumber.format(selectedAmount)} تومان <ArrowLeft size={17} /></>}
                </button>
                <p className="donation-honesty">این نسخه پرداخت آنلاین را پردازش نمی‌کند. مدیر پس از تطبیق انتقال بانکی، درخواست را تأیید می‌کند.</p>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
