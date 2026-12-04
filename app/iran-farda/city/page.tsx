import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Maximize2, Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "شهر آرمانی من | ایرانِ فردا",
  description: "محیط آزمایشی سه‌بعدی برای طراحی شهر و بررسی پیامدهای تصمیم‌های شهری.",
};

export default function IranFardaCityPage() {
  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <SiteHeader compact onDonate={() => {}} onQr={() => {}} />
      </div>
      <section className={styles.intro}>
        <Link href="/iran-farda" className={styles.back}><ArrowRight size={16}/> بازگشت به ایرانِ فردا</Link>
        <div className={styles.kicker}><Sparkles size={15}/> کارگاه ساخت آینده</div>
        <h1>شهر آرمانی من</h1>
        <p>یک شهر آزمایشی بساز، منابع را مدیریت کن و اثر تصمیم‌ها را در یک مدل آموزشی ببین.</p>
      </section>
      <section className={styles.gameFrame} aria-label="محیط سه‌بعدی شهرسازی">
        <div className={styles.frameTop}>
          <div><strong>سازندهٔ شهر سه‌بعدی</strong><span>نسخهٔ آزمایشی · ذخیره در همین مرورگر</span></div>
          <a href="/iran-farda-city/" target="_blank" rel="noreferrer"><Maximize2 size={15}/> بازکردن تمام‌صفحه</a>
        </div>
        <iframe
          className={styles.game}
          src="/iran-farda-city/"
          title="محیط سه‌بعدی شهرسازی ایرانِ فردا"
          loading="eager"
          allow="fullscreen"
        />
      </section>
      <p className={styles.disclaimer}>این یک شبیه‌سازی آموزشی و ساده‌شده است. اعداد اقتصادی، قراردادها و پیامدهای سیاستی ساختگی‌اند و پیش‌بینی یا توصیه دربارهٔ جهان واقعی محسوب نمی‌شوند.</p>
    </main>
  );
}
