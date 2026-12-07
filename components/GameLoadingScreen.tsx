"use client";

import { usePathname } from "next/navigation";
import {
  BookOpen, Clapperboard, Compass, Crown, Flag, FolderKanban, HeartHandshake,
  LibraryBig, MessageCircle, RadioTower, Shield, Sparkles, Users, WandSparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Scene = {
  key: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  tip: string;
  chapter: string;
  Icon: LucideIcon;
};

const scenes: Record<string, Scene> = {
  home: { key: "home", eyebrow: "THE CULTURE JOURNEY", title: "روایت‌های تازه در راه‌اند", subtitle: "در حال آماده‌سازی میدان روایت‌ها", tip: "هر روایت، پنجره‌ای به یک کار خوب است.", chapter: "CHAPTER 01", Icon: RadioTower },
  story: { key: "story", eyebrow: "STORY MODE", title: "در حال بارگذاری روایت", subtitle: "تصویرها و صداها به‌آرامی آماده می‌شوند", tip: "برای پخش ویدئو، دریافت فایل فقط هنگام نیاز آغاز می‌شود.", chapter: "STORY / MEDIA", Icon: Clapperboard },
  donate: { key: "donate", eyebrow: "SUPPORT MISSION", title: "آماده‌سازی مسیر همراهی", subtitle: "راه‌های مشارکت فرهنگی در حال آماده‌شدن‌اند", tip: "همراهی‌های کوچک می‌توانند زمینه‌ساز کارهای بزرگ شوند.", chapter: "MISSION 02", Icon: HeartHandshake },
  showcase: { key: "showcase", eyebrow: "CULTURAL GALLERY", title: "گشودن گنجینهٔ دستاوردها", subtitle: "نمونه‌کارهای فرهنگی در حال آماده‌شدن‌اند", tip: "هر اثر، بخشی از مسیر یک تلاش واقعی است.", chapter: "GALLERY / 03", Icon: Sparkles },
  discover: { key: "discover", eyebrow: "EXPLORE THE WORLD", title: "نقشهٔ کشف در حال ترسیم است", subtitle: "روایت‌ها و پروژه‌های مرتبط را پیدا می‌کنیم", tip: "از جست‌وجو برای پیدا کردن روایت‌های تازه استفاده کن.", chapter: "EXPLORE / 04", Icon: Compass },
  projects: { key: "projects", eyebrow: "PROJECT OPERATIONS", title: "آماده‌سازی کارگاه پروژه‌ها", subtitle: "وضعیت‌ها و فرصت‌های مشارکت دریافت می‌شوند", tip: "پیشرفت هر پروژه از گام‌های کوچک و روشن ساخته می‌شود.", chapter: "PROJECT / 05", Icon: FolderKanban },
  admin: { key: "admin", eyebrow: "COMMAND CENTER", title: "اتاق فرمان در حال اتصال است", subtitle: "داده‌ها و دسترسی‌های مدیریتی بررسی می‌شوند", tip: "دسترسی‌ها بر اساس نقش و مجوز واقعی کنترل می‌شوند.", chapter: "CONTROL / 06", Icon: Shield },
  dialogue: { key: "dialogue", eyebrow: "COMMUNITY SIGNAL", title: "در حال اتصال به گفت‌وگوها", subtitle: "پرسش‌ها و پاسخ‌های بررسی‌شده آماده می‌شوند", tip: "گفت‌وگوی خوب با شنیدن دقیق آغاز می‌شود.", chapter: "DIALOGUE / 07", Icon: MessageCircle },
  polls: { key: "polls", eyebrow: "COMMUNITY VOTE", title: "میدان دیدگاه‌ها آماده می‌شود", subtitle: "نظرسنجی‌ها و نتایج در حال دریافت‌اند", tip: "هر نتیجه همراه با زمینه و زمان انتشار معنا پیدا می‌کند.", chapter: "PULSE / 08", Icon: Users },
  studio: { key: "studio", eyebrow: "CREATIVE STUDIO", title: "استودیو در حال روشن‌شدن است", subtitle: "ابزارهای ساخت محتوای فرهنگی آماده می‌شوند", tip: "یک ایدهٔ خوب با ابزار مناسب به اثری دیدنی تبدیل می‌شود.", chapter: "STUDIO / 09", Icon: WandSparkles },
  library: { key: "library", eyebrow: "KNOWLEDGE ARCHIVE", title: "قفسه‌های دانایی در حال چیدمان‌اند", subtitle: "منابع و محتوای ذخیره‌شده بارگذاری می‌شوند", tip: "منابع معتبر را ذخیره کن تا دوباره به آن‌ها برگردی.", chapter: "ARCHIVE / 10", Icon: LibraryBig },
  organization: { key: "organization", eyebrow: "TEAM NETWORK", title: "شبکهٔ همکاری در حال شکل‌گیری است", subtitle: "جایگاه‌ها و مسیرهای مشارکت آماده می‌شوند", tip: "هر مسئولیت، محدوده و دسترسی مشخص خودش را دارد.", chapter: "TEAM / 11", Icon: Users },
  future: { key: "future", eyebrow: "FUTURE HORIZON", title: "افق ایرانِ فردا", subtitle: "در حال آماده‌سازی فضای آینده‌نگری", tip: "آینده با پرسش‌های دقیق و ایده‌های سنجیده ساخته می‌شود.", chapter: "HORIZON / 12", Icon: Flag },
  profile: { key: "profile", eyebrow: "PLAYER PROFILE", title: "پروندهٔ همراه در حال آماده‌شدن است", subtitle: "اطلاعات و فعالیت‌های قابل‌نمایش دریافت می‌شوند", tip: "سوابق مشارکتت را در یک مسیر روشن دنبال کن.", chapter: "PROFILE / 13", Icon: Crown },
  support: { key: "support", eyebrow: "HELP & SUPPORT", title: "مسیر پشتیبانی در حال اتصال است", subtitle: "راه‌های راهنمایی و پیگیری آماده می‌شوند", tip: "برای پیگیری، کد درخواست خود را نگه دار.", chapter: "SUPPORT / 14", Icon: HeartHandshake },
  default: { key: "default", eyebrow: "LOADING NEW AREA", title: "دروازهٔ بعدی در حال بازشدن است", subtitle: "محتوای این بخش به‌زودی آماده می‌شود", tip: "فرهنگ‌نما را با حوصله و همراهی کشف کن.", chapter: "NEXT AREA", Icon: BookOpen },
};

function getScene(pathname: string): Scene {
  if (pathname.startsWith("/admin")) return scenes.admin;
  if (pathname.startsWith("/donate/showcase")) return scenes.showcase;
  if (pathname.startsWith("/donate")) return scenes.donate;
  if (pathname.startsWith("/story")) return scenes.story;
  if (pathname.startsWith("/discover")) return scenes.discover;
  if (pathname.startsWith("/projects")) return scenes.projects;
  if (pathname.startsWith("/dialogue") || pathname.startsWith("/chat")) return scenes.dialogue;
  if (pathname.startsWith("/polls")) return scenes.polls;
  if (pathname.startsWith("/studio")) return scenes.studio;
  if (pathname.startsWith("/library")) return scenes.library;
  if (pathname.startsWith("/organization") || pathname.startsWith("/participation") || pathname.startsWith("/my-work")) return scenes.organization;
  if (pathname.startsWith("/iran-farda")) return scenes.future;
  if (pathname.startsWith("/profile") || pathname.startsWith("/account") || pathname.startsWith("/people")) return scenes.profile;
  if (pathname.startsWith("/support")) return scenes.support;
  if (pathname === "/") return scenes.home;
  return scenes.default;
}

function LoadingLandscape({ scene }: { scene: Scene }) {
  const { Icon } = scene;
  return (
    <div className="game-loading-landscape" aria-hidden="true">
      <div className="game-loading-halo game-loading-halo-one" />
      <div className="game-loading-halo game-loading-halo-two" />
      <div className="game-loading-grid" />
      <svg className="game-loading-terrain" viewBox="0 0 760 280" preserveAspectRatio="xMidYMax slice">
        <path d="M0 220 86 178 148 196 232 126 302 165 390 88 466 150 548 102 632 164 760 118V280H0Z" />
        <path d="M0 242 104 212 184 228 284 175 376 210 478 164 574 207 670 174 760 205V280H0Z" />
        <path d="M0 260 135 240 252 252 372 222 498 246 626 220 760 244V280H0Z" />
      </svg>
      <div className="game-loading-gate">
        <span className="game-loading-gate-ring game-loading-gate-ring-a" />
        <span className="game-loading-gate-ring game-loading-gate-ring-b" />
        <span className="game-loading-gate-core"><Icon strokeWidth={1.35} /></span>
        <span className="game-loading-orbit-dot game-loading-orbit-dot-a" />
        <span className="game-loading-orbit-dot game-loading-orbit-dot-b" />
      </div>
      <span className="game-loading-coordinate game-loading-coordinate-a">35°41' N · 51°25' E</span>
      <span className="game-loading-coordinate game-loading-coordinate-b">CULTURENAMA / WORLD 01</span>
      <div className="game-loading-stars"><i /><i /><i /><i /><i /><i /><i /></div>
    </div>
  );
}

export default function GameLoadingScreen() {
  const pathname = usePathname() || "/";
  const scene = getScene(pathname);
  const { Icon } = scene;

  return (
    <main className={`game-loading-screen game-loading-${scene.key}`} role="status" aria-live="polite" aria-label={`در حال بارگذاری ${scene.title}`}>
      <div className="game-loading-noise" aria-hidden="true" />
      <header className="game-loading-topbar">
        <span className="game-loading-brand"><span className="game-loading-brand-mark">ف</span><span>فرهنگ‌نما<small>روایتِ کارهای خوب</small></span></span>
        <span className="game-loading-chapter">{scene.chapter}</span>
      </header>

      <LoadingLandscape scene={scene} />

      <section className="game-loading-copy">
        <div className="game-loading-eyebrow"><span className="game-loading-live-dot" />{scene.eyebrow}</div>
        <h1>{scene.title}</h1>
        <p>{scene.subtitle}</p>
        <div className="game-loading-progress" aria-hidden="true"><span /></div>
        <div className="game-loading-progress-meta"><span>در حال آماده‌سازی</span><span className="game-loading-spinner"><Icon size={15} /></span></div>
      </section>

      <footer className="game-loading-footer">
        <div className="game-loading-tip"><span>راهنمای مسیر</span><p>{scene.tip}</p></div>
        <span className="game-loading-footer-mark">PRESS ON · KEEP BUILDING</span>
      </footer>
    </main>
  );
}
