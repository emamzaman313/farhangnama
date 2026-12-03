import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { ThemeControl } from "@/components/ThemeControl";
import { CompactNavigation } from "@/components/CompactNavigation";

type GalleryImage = { src: string; alt: string; caption: string };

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
  gallery,
}: {
  eyebrow?: string;
  title: string;
  summary: string;
  sections: InfoSection[];
  gallery?: GalleryImage[];
}) {
  return (
    <main className="info-page">
      <header className="info-topbar">
        <Link className="brand-lockup" href="/" aria-label="فرهنگ‌نما، صفحهٔ اصلی">
          <span className="brand-mark"><Image className="brand-mark-image" src="/brandmark.jpg" alt="" width={64} height={64} /></span>
          <span className="brand-copy"><strong>فرهنگ‌نما</strong><small>روایتِ کارهای خوب</small></span>
        </Link>
        <div className="info-top-actions">
          <CompactNavigation />
          <ThemeControl />
          <Link className="info-back-link" href="/"><ArrowRight size={15} /> بازگشت به روایت‌ها</Link>
        </div>
      </header>
      <article className="info-content">
        <span className="eyebrow"><span className="eyebrow-line" />{eyebrow}</span>
        <h1>{title}</h1>
        <p className="info-summary">{summary}</p>
        {gallery && <div className="info-photo-gallery">{gallery.map((image, index) => <figure className={`info-photo-card photo-card-${index + 1}`} key={image.src}><Image src={image.src} alt={image.alt} fill sizes="(max-width: 700px) 100vw, 33vw" /><figcaption>{image.caption}</figcaption></figure>)}</div>}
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
