"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/Providers";

export function CompactNavigation() {
  const { user, role } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const groups = [
    { title: "گشت‌وگذار", links: [
      { href: "/", label: "روایت‌های فرهنگی" },
      ...(user ? [{ href: "/?view=saved", label: "روایت‌های ذخیره‌شده" }] : []),
      { href: "/discover", label: "جست‌وجوی همهٔ بخش‌ها" },
    ] },
    { title: "فضای همراه", links: [
      { href: "/account", label: "خانهٔ همراه" },
      { href: "/profile", label: "بیوگرافی و پنل کاربری" },
      ...(user ? [{ href: `/people/${user.id}`, label: "رزومهٔ فرهنگی من" }] : []),
      { href: "/notifications", label: "مرکز اعلان‌ها" },
      { href: "/library", label: "کتابخانهٔ من" },
      { href: "/my-work", label: "مشارکت و وظایف من" },
      { href: "/studio", label: "کارگاه تولید محتوا" },
      { href: "/support-center", label: "پشتیبانی و حریم خصوصی" },
    ] },
    { title: "مشارکت و همراهی", links: [\n      { href: "/iran-farda", label: "ایرانِ فردا" },
      { href: "/dialogue", label: "پرسش و پاسخ" },
      { href: "/chat", label: "گفت‌وگوی زنده" },
      { href: "/polls", label: "نظرسنجی‌ها" },
      { href: "/projects", label: "پروژه‌های فرهنگی" },
      { href: "/organization", label: "همکاران و سمت‌ها" },
    ] },
    { title: "راهنما و پشتیبانی", links: [
      { href: "/about", label: "دربارهٔ فرهنگ‌نما" },
      { href: "/participation", label: "اصول گفت‌وگو" },
      { href: "/support", label: "پشتیبانی خصوصی" },
      { href: "/transparency", label: "شفافیت کمک‌ها" },
      { href: "/privacy", label: "حریم خصوصی" },
    ] },
    ...(role === "admin" ? [{ title: "مدیریت", links: [{ href: "/admin", label: "پنل مدیریت" }] }] : []),
  ];
  const normalizedQuery = normalizeNavigationQuery(query);
  const visibleGroups = groups
    .map((group) => ({ ...group, links: group.links.filter((link) => !normalizedQuery || normalizeNavigationQuery(link.label).includes(normalizedQuery)) }))
    .filter((group) => group.links.length > 0);

  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => searchRef.current?.focus());
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [open]);

  useEffect(() => {
    if (pathname === "/") return;
    const openSiteSearch = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== "/" || target?.matches("input, textarea, select, [contenteditable=true]")) return;
      event.preventDefault();
      window.location.href = "/discover";
    };
    window.addEventListener("keydown", openSiteSearch);
    return () => window.removeEventListener("keydown", openSiteSearch);
  }, [pathname]);

  return <div className="compact-navigation" ref={rootRef}>
    <button className="icon-button compact-menu-trigger" type="button" aria-label={open ? "بستن فهرست" : "بازکردن فهرست"} aria-expanded={open} aria-controls={open ? "compact-site-navigation" : undefined} onClick={() => setOpen((value) => { if (value) setQuery(""); return !value; })}>
      <Menu size={18} />
    </button>
    {open && <nav id="compact-site-navigation" className="compact-site-navigation" aria-label="صفحه‌های فرهنگ‌نما">
      <label className="site-nav-search"><Search size={16} /><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="کدام بخش را می‌خواهی؟" aria-label="جست‌وجو در بخش‌های سایت" /><kbd>/</kbd></label>
      {visibleGroups.length ? visibleGroups.map((group) => <section className="site-nav-group" key={group.title} aria-label={group.title}>
        <h2>{group.title}</h2>
        {group.links.map((link) => {
          const active = pathname === link.href || (link.href === "/" && pathname.startsWith("/story/"));
          return <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}>{link.href === "/discover" && <Search size={15} />} {link.label}</Link>;
        })}
      </section>) : <div className="site-nav-empty"><p>بخشی با این نام پیدا نشد.</p><Link href={`/discover?q=${encodeURIComponent(query.trim())}`} onClick={() => setOpen(false)}>جست‌وجوی «{query.trim()}» در همهٔ محتوا</Link></div>}
    </nav>}
  </div>;
}

function normalizeNavigationQuery(value: string) {
  return value.toLocaleLowerCase("fa-IR").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u064B-\u065F\u0670]/g, "").trim();
}
