import roleCatalog from "@/lib/role-catalog.json";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";

const departmentNames: Record<string, string> = {
  governance: "راهبری و امنیت", culture: "فرهنگ و محتوا", qa: "پرسش و پاسخ", community: "جامعه و نظرسنجی",
  finance: "مالی و کمک‌های مردمی", support: "پشتیبانی و خدمات اعضا", technology: "فناوری و امنیت", chat: "عملیات گفت‌وگو",
};
const departments = Object.entries(departmentNames);
const restrictedDepartments = new Set(["governance", "qa", "finance", "support", "technology", "chat"]);

export const metadata = { title: "همکاری و سمت‌ها | فرهنگ‌نما", description: "شرح مسئولیت‌ها و محدودیت‌های ۶۳ جایگاه همکاری در فرهنگ‌نما." };

export default function OrganizationPage() {
  return <main className="organization-page site-shell"><div className="site-frame"><header className="organization-top"><Link className="brand-lockup" href="/"><BrandMark /><span className="brand-copy"><strong>فرهنگ‌نما</strong><small>روایتِ کارهای خوب</small></span></Link><Link className="info-back-link" href="/">بازگشت به روایت‌ها</Link></header>
    <section className="organization-intro"><span>همکاری مسئولانه</span><h1>هر سمت، مسئولیت و مرز روشن دارد</h1><p>این فهرست، ۶۳ جایگاه تعریف‌شدهٔ سامانه را نشان می‌دهد؛ به‌معنای فعال بودن یا واگذاری آن‌ها به افراد نیست. نشان پروفایل فقط پس از انتصاب معتبر و پذیرفته‌شده نمایش داده می‌شود و به‌تنهایی دسترسی ایجاد نمی‌کند.</p></section>
    <div className="organization-groups">{departments.map(([key, title]) => { const roles = roleCatalog.filter((role) => role.department === key); if (!roles.length) return null; return <section key={key} className="organization-group"><h2>{title}<small>{roles.length} جایگاه</small></h2><div className="role-grid">{roles.map((role) => <article className="role-card" key={role.code}><header><span>{role.symbol}</span><div><h3>{role.name}</h3><small>{role.badge_label}</small></div></header>{restrictedDepartments.has(key) ? <p className="role-private">شرح وظایف و محدودیت‌ها برای مدیر یا صاحب سمت در فضای مجاز نمایش داده می‌شود.</p> : <><p><strong>مسئولیت</strong>{role.duties}</p><p><strong>محدودیت</strong>{role.limitations}</p></>}</article>)}</div></section>; })}</div>
    <p className="organization-footnote">انتساب سمت نیازمند دلیل، محدوده و بازهٔ زمانی است؛ همکار باید آن را بپذیرد. سمت مالک سامانه دو تأیید مستقل می‌خواهد. دسترسی هر فرد از مجوزهای ثبت‌شده می‌آید، نه از نشان نمایشی.</p>
  </div></main>;
}
