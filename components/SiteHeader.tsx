"use client";

import Link from "next/link";
import {
  ArrowUpLeft,
  HeartHandshake,
  Menu,
  Music2,
  QrCode,
  Search,
  Shield,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useSession } from "@/components/Providers";
import { ThemeControl } from "@/components/ThemeControl";
import { BrandMark } from "@/components/BrandMark";

export function SiteHeader({ onDonate, onQr, compact = false }: { onDonate: () => void; onQr: () => void; compact?: boolean }) {
  const { user, profile, role } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [musicAvailable, setMusicAvailable] = useState(false);

  useEffect(() => {
    const syncMusicAvailability = (event: Event) => setMusicAvailable(Boolean((event as CustomEvent<boolean>).detail));
    window.addEventListener("farhangnama:music-availability", syncMusicAvailability);
    setMusicAvailable(Boolean(document.querySelector(".music-dock")));
    return () => window.removeEventListener("farhangnama:music-availability", syncMusicAvailability);
  }, []);

  return (
    <header className="site-header">
      <Link className="brand-lockup" href="/" aria-label="فرهنگ‌نما، صفحهٔ اصلی">
        <BrandMark />
        <span className="brand-copy">
          <strong>فرهنگ‌نما</strong>
          <small>روایتِ کارهای خوب</small>
        </span>
      </Link>

      {!compact && <button
        className="icon-button menu-trigger"
        type="button"
        aria-label="نمایش فهرست"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <Menu size={21} />
      </button>}

      {!compact && <nav className={"header-nav" + (menuOpen ? " open" : "")} aria-label="فهرست اصلی">
        <a href="#feed" onClick={() => setMenuOpen(false)}>روایت‌ها</a>
        <a href="#about" onClick={() => setMenuOpen(false)}>دربارهٔ ما</a>
        {role === "admin" && <Link href="/admin" onClick={() => setMenuOpen(false)}><Shield size={15} /> پنل مدیریت</Link>}
        <button type="button" onClick={() => { onQr(); setMenuOpen(false); }}>
          <QrCode size={16} /> کدِ تراکت
        </button>
      </nav>}

      {compact && menuOpen && <nav id="compact-site-navigation" className="compact-site-navigation" aria-label="صفحه‌های فرهنگ‌نما">
        {role === "admin" && <Link href="/admin" onClick={() => setMenuOpen(false)}><Shield size={15} /> پنل مدیریت</Link>}
        <Link href="/" onClick={() => setMenuOpen(false)}>روایت‌های فرهنگی</Link>
        <Link href="/discover" onClick={() => setMenuOpen(false)}><Search size={15}/> جست‌وجوی همهٔ بخش‌ها</Link>
        {user && <Link href="/?view=saved" onClick={() => setMenuOpen(false)}>روایت‌های ذخیره‌شده</Link>}
        <Link href="/about" onClick={() => setMenuOpen(false)}>دربارهٔ فرهنگ‌نما</Link>
        <Link href="/participation" onClick={() => setMenuOpen(false)}>اصول گفت‌وگو</Link>
        <Link href="/dialogue" onClick={() => setMenuOpen(false)}>پرسش و پاسخ</Link>
        <Link href="/chat" onClick={() => setMenuOpen(false)}>گفت‌وگوی زنده</Link>
        <Link href="/organization" onClick={() => setMenuOpen(false)}>همکاران و سمت‌ها</Link>
        <Link href="/projects" onClick={() => setMenuOpen(false)}>پروژه‌های فرهنگی</Link>
        <Link href="/polls" onClick={() => setMenuOpen(false)}>نظرسنجی‌ها</Link>
        <Link href="/support" onClick={() => setMenuOpen(false)}>پشتیبانی خصوصی</Link>
        <Link href="/privacy" onClick={() => setMenuOpen(false)}>حریم خصوصی</Link>
        <Link href="/transparency" onClick={() => setMenuOpen(false)}>شفافیت کمک‌ها</Link>
      </nav>}

      <div className="header-actions">
        {compact && <button
          className="icon-button compact-menu-trigger"
          type="button"
          aria-label={menuOpen ? "بستن فهرست" : "بازکردن فهرست"}
          aria-expanded={menuOpen}
          aria-controls="compact-site-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Menu size={18} />
        </button>}
        {compact && musicAvailable && <button className="icon-button compact-music-trigger" type="button" aria-label="باز کردن کنترل موسیقی" title="موسیقی" onClick={() => window.dispatchEvent(new Event("farhangnama:open-music"))}>
          <Music2 size={17} />
        </button>}
        <ThemeControl />
        {compact && <button className="icon-button compact-qr-button" type="button" aria-label="نمایش کد QR تراکت" onClick={onQr}><QrCode size={17} /></button>}
        <button className={"support-button" + (compact ? " header-support-compact" : "")} type="button" onClick={onDonate} aria-label="حمایت مالی">
          <HeartHandshake size={17} />
          <span>حمایت مالی</span>
        </button>
        {user ? (
          <Link className="profile-pill" href="/profile" title="حساب کاربری">
            <span className="avatar-dot">
              {profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : <UserRound size={16} />}
            </span>
            <span className="profile-pill-label">{profile?.display_name || "حساب من"}</span>
            {role === "admin" && <Shield className="admin-mini" size={14} />}
            <ArrowUpLeft size={15} />
          </Link>
        ) : (
          <Link className="login-button" href="/login" aria-label="ورود / عضویت">
            <span>ورود / عضویت</span>
            <ArrowUpLeft size={16} />
          </Link>
        )}
      </div>
    </header>
  );
}
