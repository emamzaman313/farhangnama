import Link from "next/link";
import { ArrowRight, Flower2 } from "lucide-react";
import { ThemeControl } from "@/components/ThemeControl";

export type InfoSection = {
  heading: string;
  body?: string;
  bullets?: string[];
};

export function InfoPage({
  eyebrow = "فرهنگ‌نما",
  title,
  summary,
  sections,
}: {
  eyebrow?: string;
  title: string;
  summary: string;
  sections: InfoSection[];
}) {
  return (
    <main className="info-page">
      <header className="info-topbar">
        <Link className="brand-lockup" href="/" aria-label="فرهنگ‌نما، صفحهٔ اصلی">
          <span className="brand-mark"><Flower2 size={22} /></span>
          <span className="brand-copy"><strong>فرهنگ‌نما</strong><small>روایتِ کارهای خوب</small></span>
        </Link>
        <div className="info-top-actions">
          <ThemeControl />
          <Link className="info-back-link" href="/"><ArrowRight size={15} /> بازگشت به روایت‌ها</Link>
        </div>
      </header>
      <article className="info-content">
        <span className="eyebrow"><span className="eyebrow-line" />{eyebrow}</span>
        <h1>{title}</h1>
        <p className="info-summary">{summary}</p>
        <div className="info-section-list">
          {sections.map((section) => (
            <section className="info-section" key={section.heading}>
              <h2>{section.heading}</h2>
              {section.body && <p>{section.body}</p>}
              {section.bullets && <ul>{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
            </section>
          ))}
        </div>
        <footer className="info-footer">
          <Link href="/">دیدن کارهای فرهنگی <ArrowRight size={15} /></Link>
          <span>فرهنگ‌نما · هر کار فرهنگی، یک روایت برای فردا</span>
        </footer>
      </article>
    </main>
  );
}
