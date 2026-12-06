import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { CulturalShowcase } from "@/components/CulturalShowcase";
import "./showcase.css";
export const metadata={title:"نمایشگاه کارهای فرهنگی | فرهنگ‌نما",description:"نمونه‌هایی از آثار، پویش‌ها و فعالیت‌های فرهنگی فرهنگ‌نما."};
export default function CulturalShowcasePage(){return <main className="culture-showcase-page site-shell"><div className="site-frame"><SiteHeader compact onDonate={()=>{window.location.href="/donate"}} onQr={()=>{window.location.href="/#feed"}}/><Link className="culture-showcase-page-back" href="/donate"><ArrowRight size={16}/> بازگشت به صفحهٔ حمایت</Link><CulturalShowcase mode="gallery"/><footer className="culture-showcase-page-footer"><span>فرهنگ‌نما · همراهی برای ساختن کارهای فرهنگی</span><Link href="/donate">همراهی با فعالیت‌های فرهنگی <ArrowRight size={15}/></Link></footer></div></main>}
