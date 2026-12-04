import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Maximize2, Sparkles } from "lucide-react";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "آرمان‌شهر ایران آینده | فرهنگ‌نما",
  description: "نسخه اصلی و متن‌باز Fable Cities در کارگاه سه‌بعدی ایرانِ فردا.",
};

const GAME_URL = "/iran-farda-city/index.html?demo=0&menu=0&cam=city&quality=high&perfguard=0";

export default function IranFardaCityPage() {
  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <Link href="/" className={styles.brand}>فرهنگ‌نما <span>·</span> ایرانِ فردا</Link>
      </div>
      <section className={styles.intro}>
        <Link href="/iran-farda" className={styles.back}><ArrowRight size={16}/> بازگشت به ایرانِ فردا</Link>
        <div className={styles.kicker}><Sparkles size={15}/> کارگاه ساخت آینده</div>
        <h1>آرمان‌شهر ایران آینده</h1>
        <p>جهان سه‌بعدی Fable Cities با کیفیت High؛ از یک زمین آماده شروع کن و شهر خودت را مرحله‌به‌مرحله بساز.</p>
      </section>
      <section className={styles.gameFrame} aria-label="بازی اصلی Fable Cities">
        <div className={styles.frameTop}>
          <div>
            <strong>Fable Cities · سورس اصلی</strong>
            <span>اجرای محلی کد اصلی در فرهنگ‌نما؛ بافت‌های حجیم از میزبان رسمی پروژه بارگذاری می‌شوند.</span>
          </div>
          <a href={GAME_URL} target="_blank" rel="noreferrer">
            <Maximize2 size={15}/> اجرای تمام‌صفحه
          </a>
        </div>
        <iframe
          className={styles.game}
          src={GAME_URL}
          title="Fable Cities — بازی اصلی شهرسازی سه‌بعدی"
          loading="eager"
          allow="fullscreen; autoplay"
        />
      </section>
      <p className={styles.disclaimer}>
        کد بازی از مخزن عمومی Fable Cities با مجوز MIT دریافت و در این پروژه به‌صورت زیرماژول نسخه‌بندی‌شده نگهداری می‌شود.
        برای کاهش حجم استقرار، دارایی‌های حجیم از میزبان رسمی سازنده بارگذاری می‌شوند.
        این پروژه مستقل است و وابستگی یا تأیید رسمی از سوی سازندگان Cities: Skylines ندارد.
      </p>
    </main>
  );
}
