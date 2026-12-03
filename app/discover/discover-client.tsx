"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpLeft, BookOpenText, CalendarDays, MapPin, Search, Vote } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { DiscoveryToolkit } from "@/components/DiscoveryToolkit";
import "./discover-toolkit.css";
import { supabase } from "@/lib/supabase";

type Kind = "story" | "project" | "poll";
type Result = { id: string; kind: Kind; title: string; summary: string; category: string; location: string; image: string | null; date: string; href: string };
const kindLabels: Record<Kind | "all", string> = { all: "همه", story: "روایت‌ها", project: "پروژه‌ها", poll: "نظرسنجی‌ها" };
const emptySearch = "";

function safeSearchValue(value: string, removeMarks = false) {
  let safe = value.toLocaleLowerCase("fa-IR").replace(/[يى]/g, "ی").replace(/ك/g, "ک");
  if (removeMarks) safe = safe.replace(/[\u064B-\u065F\u0670]/g, "");
  // PostgREST .or() uses a filter grammar; remove punctuation so input cannot add filters or wildcards.
  return safe.replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim();
}
function searchPatterns(value: string) {
  const persian = safeSearchValue(value);
  const plain = safeSearchValue(value, true);
  const arabic = plain.replace(/ی/g, "ي").replace(/ک/g, "ك");
  return [...new Set([persian, plain, arabic].filter(Boolean))].map((s) => `%${s}%`);
}
function toResults(kind: Kind, rows: Record<string, unknown>[]): Result[] {
  return rows.map((row) => {
    const id = String(row.id);
    const title = String(row.title || "");
    const summary = String(row.caption || row.summary || row.purpose || "");
    return {
      id, kind, title, summary, category: String(row.category || ""), location: String(row.location || ""),
      image: (row.thumbnail_url || row.cover_url || (row.media_type === "image" ? row.media_url : null)) as string | null,
      date: String(row.created_at || row.starts_at || ""),
      href: kind === "story" ? `/story/${id}` : kind === "project" ? `/projects?project=${encodeURIComponent(id)}#project-${id}` : `/polls?poll=${encodeURIComponent(id)}#poll-${id}`,
    };
  });
}

type SearchRows = { rows: Record<string, unknown>[]; error: boolean };
async function collectMatches(requests: PromiseLike<unknown>[]): Promise<SearchRows> {
  const results = await Promise.all(requests);
  const rows = new Map<string, Record<string, unknown>>();
  let error = false;
  for (const response of results as { data?: unknown; error?: unknown }[]) {
    error ||= Boolean(response.error);
    const data = (response.data || []) as Record<string, unknown>[];
    for (const row of data) rows.set(String(row.id), row);
  }
  return { rows: [...rows.values()], error };
}

async function searchPosts(query: string): Promise<SearchRows> {
  if (!supabase) return { rows: [], error: false };
  const build = () => supabase!.from("posts").select("id,title,caption,category,location,media_type,media_url,thumbnail_url,created_at").eq("published", true);
  if (!query) {
    const result = await build().order("created_at", { ascending: false }).limit(12);
    return { rows: (result.data || []) as unknown as Record<string, unknown>[], error: Boolean(result.error) };
  }
  const patterns = searchPatterns(query);
  return collectMatches(patterns.map((pattern) => build().or(["title", "caption", "category", "location"].map((field) => `${field}.ilike.${pattern}`).join(",")).limit(60)));
}

async function searchProjects(query: string): Promise<SearchRows> {
  if (!supabase) return { rows: [], error: false };
  const build = () => supabase!.from("cultural_projects").select("id,title,summary,goal,cover_url,cover_alt,status,starts_at,created_at").in("status", ["active", "completed"]);
  if (!query) {
    const result = await build().order("created_at", { ascending: false }).limit(8);
    return { rows: (result.data || []) as unknown as Record<string, unknown>[], error: Boolean(result.error) };
  }
  const patterns = searchPatterns(query);
  return collectMatches(patterns.map((pattern) => build().or(["title", "summary", "goal"].map((field) => `${field}.ilike.${pattern}`).join(",")).limit(60)));
}

async function searchPolls(query: string): Promise<SearchRows> {
  if (!supabase) return { rows: [], error: false };
  const now = new Date().toISOString();
  const build = () => supabase!.from("polls").select("id,title,purpose,methodology,audience,starts_at,created_at").eq("status", "active").or(`starts_at.is.null,starts_at.lte.${now}`).or(`ends_at.is.null,ends_at.gt.${now}`);
  if (!query) {
    const result = await build().order("starts_at", { ascending: false }).limit(8);
    return { rows: (result.data || []) as unknown as Record<string, unknown>[], error: Boolean(result.error) };
  }
  const patterns = searchPatterns(query);
  return collectMatches(patterns.map((pattern) => build().or(["title", "purpose", "methodology", "audience"].map((field) => `${field}.ilike.${pattern}`).join(",")).limit(60)));
}

export default function DiscoverClient() {
  const [query, setQuery] = useState(emptySearch);
  const [kind, setKind] = useState<Kind | "all">("all");
  const [category, setCategory] = useState("همهٔ موضوع‌ها");
  const [location, setLocation] = useState("همهٔ مکان‌ها");
  const [sortMode, setSortMode] = useState<"newest" | "oldest" | "title">("newest");
  const [period, setPeriod] = useState<"all" | "7" | "30" | "365">("all");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuery((params.get("q") || "").slice(0, 160));
    const requestedKind = params.get("kind");
    if (requestedKind === "story" || requestedKind === "project" || requestedKind === "poll") setKind(requestedKind);
    setCategory(params.get("category") || "همهٔ موضوع‌ها");
    setLocation(params.get("location") || "همهٔ مکان‌ها");
    const requestedSort = params.get("sort");
    if (requestedSort === "oldest" || requestedSort === "title") setSortMode(requestedSort);
    const requestedPeriod = params.get("period");
    if (requestedPeriod === "7" || requestedPeriod === "30" || requestedPeriod === "365") setPeriod(requestedPeriod);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (kind !== "all") params.set("kind", kind);
    if (category !== "همهٔ موضوع‌ها") params.set("category", category);
    if (location !== "همهٔ مکان‌ها") params.set("location", location);
    if (sortMode !== "newest") params.set("sort", sortMode);
    if (period !== "all") params.set("period", period);
    window.history.replaceState(null, "", params.size ? `/discover?${params}` : "/discover");
  }, [category, kind, location, period, query, ready, sortMode]);

  const load = useCallback(async () => {
    if (!supabase) { setResults([]); setLoading(false); return; }
    const id = ++requestId.current;
    setLoading(true); setError("");
    const text = query.trim();
    try {
      const [stories, projects, polls] = await Promise.all([searchPosts(text), searchProjects(text), searchPolls(text)]);
      if (requestId.current !== id) return;
      const combined = [
        ...toResults("story", stories.rows),
        ...toResults("project", projects.rows),
        ...toResults("poll", polls.rows),
      ].sort((a, b) => b.date.localeCompare(a.date));
      setResults(combined);
      if (stories.error || projects.error || polls.error) setError("بخشی از فهرست بارگذاری نشد. می‌توانی دوباره تلاش کنی.");
    } catch {
      if (requestId.current === id) setError("جست‌وجو انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.");
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    if (!ready) return;
    requestId.current += 1;
    const timer = window.setTimeout(() => void load(), query.trim() ? 260 : 0);
    return () => window.clearTimeout(timer);
  }, [load, query, ready]);

  const categories = useMemo(() => ["همهٔ موضوع‌ها", ...new Set(results.filter((item) => item.kind === "story").map((item) => item.category).filter(Boolean))], [results]);
  const locations = useMemo(() => ["همهٔ مکان‌ها", ...new Set(results.filter((item) => item.kind === "story").map((item) => item.location).filter(Boolean))], [results]);
  const visible = useMemo(() => {
    const cutoff = period === "all" ? 0 : Date.now() - Number(period) * 86400000;
    return results.filter((item) => (kind === "all" || item.kind === kind) && (item.kind !== "story" || (category === "همهٔ موضوع‌ها" || item.category === category) && (location === "همهٔ مکان‌ها" || item.location === location)) && (!cutoff || !item.date || Date.parse(item.date) >= cutoff))
      .sort((a, b) => sortMode === "title" ? a.title.localeCompare(b.title, "fa") : sortMode === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
  }, [category, kind, location, period, results, sortMode]);

  const clear = () => { setQuery(""); setKind("all"); setCategory("همهٔ موضوع‌ها"); setLocation("همهٔ مکان‌ها"); setSortMode("newest"); setPeriod("all"); };
  const redirectHome = () => { window.location.href = "/"; };
  return <main className="site-shell discover-page"><div className="site-frame">
    <SiteHeader compact onDonate={redirectHome} onQr={redirectHome}/>
    <section className="discover-intro"><span className="discover-eyebrow"><Search size={15}/> فرهنگ‌نما، از یک نگاه</span><h1>چیزی که دنبالش هستی را پیدا کن</h1><p>روایت‌ها، پروژه‌های فرهنگی و نظرسنجی‌های فعال را در یک جست‌وجو ببین.</p></section>
    <section className="discover-controls" aria-label="جست‌وجو و پالایش فرهنگ‌نما">
      <label className="discover-search"><Search size={19}/><input id="discover-search-input" autoComplete="off" type="search" maxLength={160} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="عنوان، موضوع، مکان یا عبارت…" aria-label="جست‌وجو در فرهنگ‌نما"/><kbd>/</kbd></label>
      <div className="discover-kinds" role="group" aria-label="نوع نتیجه">{(["all", "story", "project", "poll"] as const).map((value)=><button type="button" key={value} aria-pressed={kind===value} className={kind===value?"active":""} onClick={()=>setKind(value)}>{kindLabels[value]}</button>)}</div>
      <div className="discover-facets">{kind!=="project"&&kind!=="poll"&&categories.length>1&&<label>موضوع روایت<select value={category} onChange={(event)=>setCategory(event.target.value)}>{categories.map((value)=><option key={value}>{value}</option>)}</select></label>}{kind!=="project"&&kind!=="poll"&&locations.length>1&&<label><MapPin size={14}/> مکان<select value={location} onChange={(event)=>setLocation(event.target.value)}>{locations.map((value)=><option key={value}>{value}</option>)}</select></label>}{(query||kind!=="all"||category!=="همهٔ موضوع‌ها"||location!=="همهٔ مکان‌ها")&&<button type="button" className="discover-clear" onClick={clear}>پاک‌کردن پالایه‌ها</button>}</div>
    </section>
    <DiscoveryToolkit query={query} setQuery={setQuery} kind={kind} setKind={setKind} category={category} setCategory={setCategory} location={location} setLocation={setLocation} categories={categories} locations={locations} results={results} sortMode={sortMode} setSortMode={setSortMode} period={period} setPeriod={setPeriod} layout={layout} setLayout={setLayout} onClear={clear} />
    <section className="discover-results" aria-live="polite" aria-busy={loading}>
      <div className="discover-results-head"><div><span>نتیجهٔ جست‌وجو</span><h2>{loading?"در حال جست‌وجو…":`${visible.length.toLocaleString("fa-IR")} مورد`}</h2></div>{query.trim()?<small>نگارش‌های رایج حروف فارسی و عربی جست‌وجو می‌شوند؛ برای هر نگارش تا ۶۰ نتیجه دریافت می‌شود.</small>:<small>تازه‌ترین موارد عمومی</small>}</div>
      {error&&<p className="notice notice-error" role="alert">{error}<button className="text-link" type="button" onClick={()=>void load()}> تلاش دوباره</button></p>}
      {loading?<div className="discover-skeleton-grid" aria-label="در حال بارگذاری"><span className="discover-skeleton"/><span className="discover-skeleton"/><span className="discover-skeleton"/></div>:visible.length>0?<div className={"discover-grid" + (layout === "list" ? " is-list" : "")}>{visible.map((item)=>{const Icon=item.kind==="story"?BookOpenText:item.kind==="project"?CalendarDays:Vote;return <article className="discover-result-card" key={`${item.kind}-${item.id}`}><Link href={item.href} aria-label={`${kindLabels[item.kind]}: ${item.title}`}>{item.image?<img className="discover-result-image" src={item.image} alt="" loading="lazy"/>:<div className={`discover-result-image discover-result-placeholder ${item.kind}`}><Icon size={24}/></div>}<div className="discover-result-copy"><span className="discover-result-type"><Icon size={13}/>{kindLabels[item.kind]}</span><h3>{item.title}</h3>{item.summary&&<p>{item.summary}</p>}<div className="discover-result-meta">{item.category&&<span>{item.category}</span>}{item.location&&<span><MapPin size={12}/>{item.location}</span>}{item.date&&<time dateTime={item.date}>{new Date(item.date).toLocaleDateString("fa-IR",{month:"long",day:"numeric"})}</time>}</div><span className="discover-result-action">مشاهده <ArrowUpLeft size={14}/></span></div></Link></article>;})}</div>:!loading&&<div className="discover-empty"><BookOpenText size={28}/><h2>{supabase?"نتیجه‌ای پیدا نشد":"اتصال فهرست آماده نیست"}</h2><p>{supabase?"عبارت دیگری را امتحان کن یا پالایه‌ها را بردار.":"فهرست عمومی پس از اتصال پایگاه داده در دسترس قرار می‌گیرد."}</p>{(query||kind!=="all"||category!=="همهٔ موضوع‌ها"||location!=="همهٔ مکان‌ها")&&<button className="button button-outline" type="button" onClick={clear}>پاک‌کردن پالایه‌ها</button>}{!query&&<Link className="button button-outline" href="/">دیدن فید روایت‌ها</Link>}</div>}
    </section>
  </div></main>;
}
