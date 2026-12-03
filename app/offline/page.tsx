import Link from "next/link";
import { ArrowUpLeft, WifiOff } from "lucide-react";

export default function OfflinePage() {
  return <main className="site-shell offline-page"><section className="offline-card"><span><WifiOff size={25}/></span><small>حالت آفلاین</small><h1>این صفحه هنوز در دسترس نیست</h1><p>پوستهٔ صفحهٔ اصلی و روایت‌هایی که باز کرده‌ای ذخیره می‌شوند؛ عکس‌ها و ویدیوها برای نمایش به اینترنت نیاز دارند. صفحه‌های حساب، مدیریت، پشتیبانی و جست‌وجو در حافظهٔ آفلاین نگه‌داری نمی‌شوند.</p><Link className="button button-primary" href="/">تلاش دوباره <ArrowUpLeft size={15}/></Link></section></main>;
}
