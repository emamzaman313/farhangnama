"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Clock3, LoaderCircle, RefreshCw, Search, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { ThemeControl } from "@/components/ThemeControl";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type AdminUser = {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  profile: { display_name: string; avatar_url: string | null };
};
type UserPage = { users: AdminUser[]; page: number; nextPage: number | null };

const faDate = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" });
const faNumber = new Intl.NumberFormat("fa-IR");

export function AdminUsers() {
  const { user, role, loading: sessionLoading } = useSession();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<UserPage>({ users: [], page: 1, nextPage: null });
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadUsers = useCallback(async () => {
    if (!supabase || role !== "admin") return;
    setBusy(true); setError("");
    const { data, error: invokeError } = await supabase.functions.invoke("admin-users", { body: { page, perPage: 30 } });
    if (invokeError || data?.error || !Array.isArray(data?.users)) {
      setError(data?.error || "فهرست کاربران بارگیری نشد. دوباره تلاش کن.");
    } else {
      setResult(data as UserPage);
    }
    setBusy(false);
  }, [page, role]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);
  const shownUsers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("fa-IR");
    return result.users.filter((item) => !term || `${item.profile.display_name} ${item.email}`.toLocaleLowerCase("fa-IR").includes(term));
  }, [result.users, search]);

  if (sessionLoading) return <main className="admin-loading"><span className="spinner" /><span>دسترسی مدیر بررسی می‌شود…</span></main>;
  if (!user || role !== "admin") return <main className="admin-gate"><div className="admin-gate-card"><span className="auth-icon"><ShieldCheck size={23} /></span><span className="eyebrow">فهرست خصوصی</span><h1>این بخش مخصوص مدیر است</h1><p>برای دیدن حساب‌ها باید با حساب مدیر وارد شوی.</p><Link className="button button-primary full-button" href="/admin">بازگشت به پنل مدیریت <ArrowLeft size={16} /></Link></div></main>;

  return (
    <main className="admin-users-page">
      <header className="admin-users-topbar">
        <Link className="brand-lockup" href="/"><BrandMark /><span className="brand-copy"><strong>فرهنگ‌نما</strong><small>مدیریت جامعه</small></span></Link>
        <div><ThemeControl /><Link className="button button-secondary" href="/admin">بازگشت به پنل <ArrowLeft size={15} /></Link></div>
      </header>
      <section className="admin-users-content">
        <div className="admin-users-heading"><span className="eyebrow"><UsersRound size={15} /> اعضای فرهنگ‌نما</span><h1>حساب‌ها و آخرین ورود</h1><p>زمان آخرین ورود از سوابق احراز هویت خوانده می‌شود و ممکن است برای حسابی که هنوز وارد نشده خالی باشد.</p></div>
        <div className="admin-users-toolbar"><label className="admin-users-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجو با نام یا ایمیل" /></label><span className="admin-users-count">{faNumber.format(shownUsers.length)} کاربر در این صفحه</span><button className="button button-secondary" type="button" onClick={() => void loadUsers()} disabled={busy}>{busy ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />} تازه‌سازی</button></div>
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        <section className="admin-users-list" aria-label="فهرست حساب‌های کاربران">
          {busy && !result.users.length ? <div className="admin-users-empty"><LoaderCircle className="spin" size={24} /><span>در حال دریافت فهرست امن کاربران…</span></div>
            : shownUsers.length ? shownUsers.map((item) => <article className="admin-user-row" key={item.id}>
              <span className="admin-user-avatar">{item.profile.avatar_url ? <img src={item.profile.avatar_url} alt="" /> : <UserRound size={20} />}</span>
              <div className="admin-user-identity"><strong>{item.profile.display_name || "همراه فرهنگ"}</strong><span dir="ltr">{item.email || "ایمیل ثبت نشده"}</span><small>عضویت: {dateLabel(item.createdAt)}</small></div>
              <div className="admin-user-last-login"><span><Clock3 size={15} /> آخرین ورود</span><b>{item.lastSignInAt ? dateLabel(item.lastSignInAt) : "هنوز وارد نشده"}</b></div>
              <span className="admin-user-id" title={item.id}>{item.id.slice(0, 8)}…</span>
            </article>)
              : <div className="admin-users-empty"><UsersRound size={24} /><span>{search ? "کاربری با این عبارت پیدا نشد." : "کاربری در این صفحه نیست."}</span></div>}
        </section>
        <div className="admin-users-pagination"><button className="button button-secondary" type="button" disabled={page <= 1 || busy} onClick={() => setPage((value) => Math.max(1, value - 1))}><ArrowUpRight size={15} /> قبلی</button><span>صفحهٔ {faNumber.format(page)}</span><button className="button button-secondary" type="button" disabled={!result.nextPage || busy} onClick={() => setPage(result.nextPage || page + 1)}>بعدی <ArrowUpRight className="admin-next-arrow" size={15} /></button></div>
      </section>
    </main>
  );
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "نامشخص" : faDate.format(date);
}
