import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import LightCity from "./LightCity";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "آرمان‌شهر ایران آینده | فرهنگ‌نما",
  description: "شهرساز تصویری ایرانِ فردا؛ بناهای شاخص، زوم چندمرحله‌ای، استخدام نیروی انسانی، اقتصاد پویا و انیمیشن‌های سبک شهری.",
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
        <p>شهر بساز، اقتصاد را مدیریت کن، برای مردم خدمات فراهم کن و مأموریت‌های توسعهٔ شهری را به پایان برسان.</p>
      </section>
      <LightCity />
      <p className={styles.disclaimer}>
        موتور دوبعدی کم‌مصرف با ساختمان‌های تخصصی، مدیریت نیروی انسانی، بهره‌وری وابسته به استخدام و انیمیشن پرچم‌ها، دود، چراغ‌ها و فعالیت کارکنان.
      </p>
    </main>
  );
}
