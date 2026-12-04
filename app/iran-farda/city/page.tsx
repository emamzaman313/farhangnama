import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Maximize2, ExternalLink, Sparkles } from "lucide-react";
import styles from "./page.module.css";

const FABLE_CITIES_URL = "https://fable-cities.rawscollections.com/";

export const metadata: Metadata = {
  title: "آرمان‌شهر ایران آینده | فرهنگ‌نما",
  description: "اجرای نسخه اصلی بازی شهرسازی سه‌بعدی Fable Cities در بخش ایرانِ فردا.",
};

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
        <p>نسخه اصلی Fable Cities در محیط فرهنگ‌نما؛ شهر بساز، جاده‌کشی کن و رشد شهر را در شبیه‌سازی زنده تماشا کن.</p>
      </section>
      <section className={styles.gameFrame} aria-label="بازی اصلی Fable Cities">
        <div className={styles.frameTop}>
          <div>
            <strong>Fable Cities · نسخه اصلی</strong>
            <span>بازی اصلی از میزبان رسمی سازنده بارگذاری می‌شود؛ برای تجربه بهتر از رایانه و مرورگر به‌روز استفاده کن.</span>
          </div>
          <a href={FABLE_CITIES_URL} target="_blank" rel="noreferrer">
            <Maximize2 size={15}/> اجرای مستقل
          </a>
        </div>
        <iframe
          className={styles.game}
          src={FABLE_CITIES_URL}
          title="Fable Cities — بازی اصلی شهرسازی سه‌بعدی"
          loading="eager"
          allow="fullscreen; autoplay"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </section>
      <p className={styles.disclaimer}>
        این صفحه، نسخه اصلی بازی را از میزبان رسمی آن نمایش می‌دهد و هنوز به معنی انتقال کامل فایل‌های سورس و دارایی‌ها به سرور فرهنگ‌نما نیست.
        Fable Cities یک پروژه مستقل است؛ اعتبار و مجوزهای آن متعلق به سازندگان و صاحبان دارایی‌های مربوط است.
      </p>
    </main>
  );
}
