import Link from "next/link";
import { ArrowRight, Flower2 } from "lucide-react";
import { AuthForm } from "@/components/AuthForm";

export default function LoginPage() {
  return (
    <main className="auth-page">
      <div className="auth-page-top">
        <Link className="brand-lockup" href="/"><span className="brand-mark"><Flower2 size={22} /></span><span className="brand-copy"><strong>فرهنگ‌نما</strong><small>روایتِ کارهای خوب</small></span></Link>
        <Link className="back-home-link" href="/"><ArrowRight size={15} /> بازگشت به سایت</Link>
      </div>
      <div className="auth-page-grid">
        <section className="auth-story-side">
          <span className="auth-side-kicker"><span className="kicker-line" /> عضویت در حلقهٔ همراهان</span>
          <h2>قصه‌ها وقتی<br /><em>با هم گفته می‌شوند،</em><br />زنده می‌مانند.</h2>
          <p>یک حساب بساز، با احترام نظر بده، حمایت‌هایت را پیگیری کن و بخشی از ادامهٔ کارهای فرهنگی محله باش.</p>
          <div className="auth-quote"><span>“</span><b>تماشا برای همه،<br />همراهی با انتخاب تو.</b><small>فرهنگ‌نما</small></div>
        </section>
        <AuthForm />
      </div>
      <footer className="auth-page-footer"><span>تماشا آزاد است</span><span>نظرها با بررسی مدیر منتشر می‌شوند</span><span>اطلاعات حساب رمزگذاری‌شده است</span></footer>
    </main>
  );
}
