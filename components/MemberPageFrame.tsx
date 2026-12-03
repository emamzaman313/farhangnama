import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpLeft, Bell, BookMarked, BriefcaseBusiness, CircleUserRound, FileText, HeartHandshake, LayoutDashboard, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";

const nav = [
  { href: "/account", label: "خانهٔ همراه", Icon: LayoutDashboard },
  { href: "/profile", label: "بیوگرافی", Icon: CircleUserRound },
  { href: "/notifications", label: "اعلان‌ها", Icon: Bell },
  { href: "/library", label: "کتابخانهٔ من", Icon: BookMarked },
  { href: "/participation", label: "مشارکت و وظایف", Icon: BriefcaseBusiness },
  { href: "/studio", label: "کارگاه محتوا", Icon: FileText },
  { href: "/support-center", label: "پشتیبانی و حریم خصوصی", Icon: ShieldCheck },
];

export function MemberPageFrame({ children, active, eyebrow, title, description, actions }: {
  children: ReactNode; active?: string; eyebrow: string; title: string; description: string; actions?: ReactNode;
}) {
  return <main className="member-hub-page"><div className="member-hub-frame">
    <div className="member-hub-top"><SiteHeader compact onDonate={() => { window.location.href = "/support-center"; }} onQr={() => { window.location.href = "/"; }} /></div>
    <section className="member-hub-hero"><div className="member-hub-hero-copy"><span className="member-hub-eyebrow"><HeartHandshake size={14}/>{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{actions && <div className="member-hub-hero-actions">{actions}</div>}</section>
    <nav className="member-hub-nav" aria-label="فضای شخصی">{nav.map(({href,label,Icon})=><Link key={href} href={href} aria-current={active===href?"page":undefined}><Icon size={14}/>{label}</Link>)}</nav>
    <div className="member-hub-content">{children}</div>
  </div></main>;
}

export function MemberSignInGate({ title = "این بخش به حساب همراه نیاز دارد" }: { title?: string }) {
  return <section className="member-hub-panel member-hub-empty"><span><CircleUserRound size={22}/></span><b>{title}</b><p>برای مشاهده و مدیریت اطلاعات شخصی، ابتدا وارد حساب فرهنگ‌نما شو.</p><Link className="button button-primary" href="/login">ورود یا عضویت <ArrowUpLeft size={14}/></Link></section>;
}
