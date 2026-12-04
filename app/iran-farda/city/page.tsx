import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import LightCity from "./LightCity";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "آرمان‌شهر ایران آینده | فرهنگ‌نما",
  description: "شهرساز سبک و کم‌مصرف ایرانِ فردا؛ ساخت خیابان‌ها، خانه‌ها و فضاهای شهری.",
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
        <p>یک شهرساز تازه، سبک و تعاملی؛ شهر را قطعه‌به‌قطعه بساز، جمعیت را افزایش بده و بودجه را مدیریت کن.</p>
      </section>
      <LightCity />
      <p className={styles.disclaimer}>
        این نسخه با موتور دوبعدی اختصاصی و رندر کم‌هزینه ساخته شده است؛ برای شروع به بارگذاری مدل سه‌بعدی، بافت‌های حجیم یا پردازش مداوم نیاز ندارد.
      </p>
    </main>
  );
}
