"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpLeft, Banknote, Clock3, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";

type Summary = { confirmedDonationToman: number; confirmedDonationCount: number; paidExpenseToman: number; paidExpenseCount: number; updatedAt: string; campaigns: { id: string; title: string; purpose: string; target_toman: number | null; starts_at: string | null; ends_at: string | null }[] };
const toman = new Intl.NumberFormat("fa-IR");

export function FinanceTransparency() {
  const [summary,setSummary]=useState<Summary|null>(null); const [error,setError]=useState(""); const [loading,setLoading]=useState(true);
  useEffect(()=>{if(!supabase){setError("اتصال گزارش مالی آماده نیست.");setLoading(false);return;}void supabase.functions.invoke("dialogue",{body:{action:"finance_summary"}}).then(({data,error:invokeError})=>{if(invokeError||data?.error)setError("گزارش تجمیعی فعلاً در دسترس نیست.");else setSummary(data as Summary);}).finally(()=>setLoading(false));},[]);
  return <main className="finance-transparency-page site-shell"><div className="site-frame"><SiteHeader compact onDonate={()=>{window.location.href="/#feed";}} onQr={()=>{window.location.href="/#feed";}}/><div className="finance-public-shell"><header className="workbench-header"><div><Link href="/" className="workbench-back">روایت‌های فرهنگی <ArrowUpLeft size={15}/></Link><span className="eyebrow">حساب‌وکتاب روشن</span><h1>گزارش مالی فرهنگ‌نما</h1><p>فقط انتقال‌های تأییدشده و هزینه‌هایی که پرداختشان ثبت شده در این جمع‌بندی می‌آیند.</p></div><ShieldCheck size={26}/></header>
    {error&&<p className="dialogue-error" role="alert">{error}</p>}
    {loading?<div className="dialogue-empty">در حال دریافت گزارش…</div>:summary&&<><section className="finance-summary-grid"><article><span>کمک‌های تأییدشده</span><strong>{toman.format(summary.confirmedDonationToman)} <small>تومان</small></strong><small>{toman.format(summary.confirmedDonationCount)} انتقال تأییدشده</small></article><article><span>هزینه‌های پرداخت‌شده</span><strong>{toman.format(summary.paidExpenseToman)} <small>تومان</small></strong><small>{toman.format(summary.paidExpenseCount)} پرداخت ثبت‌شده</small></article><article><span>ماندهٔ محاسباتی</span><strong>{toman.format(summary.confirmedDonationToman-summary.paidExpenseToman)} <small>تومان</small></strong><small>تفاضل دو عدد بالا؛ صورت‌حساب بانکی نیست.</small></article></section>
      <section className="finance-public-note"><Clock3 size={16}/><p>این گزارش در {new Date(summary.updatedAt).toLocaleString("fa-IR")} به‌روز شده است. درخواست انتقال یا هزینهٔ ثبت‌شده تا زمان تأیید/پرداخت در ارقام نیامده است. این صفحه دادهٔ هویتی حامیان را نمایش نمی‌دهد.</p></section>
      <section className="finance-campaigns"><h2><Banknote size={18}/> کمپین‌های فعال</h2>{summary.campaigns.map((campaign)=><article key={campaign.id}><h3>{campaign.title}</h3><p>{campaign.purpose}</p>{campaign.target_toman&&<small>هدف اعلام‌شده: {toman.format(campaign.target_toman)} تومان</small>}</article>)}{summary.campaigns.length===0&&<div className="dialogue-empty">کمپین فعالی برای کمک مالی منتشر نشده است.</div>}</section>
    </>}
    <footer><p>کمک از طریق انتقال بانکی ثبت می‌شود و پرداخت آنلاین در این نسخه فعال نیست.</p><Link className="button button-outline" href="/privacy">خواندن سیاست حریم خصوصی <ArrowUpLeft size={14}/></Link></footer></div></div></main>;
}
