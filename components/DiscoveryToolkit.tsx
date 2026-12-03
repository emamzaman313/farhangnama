"use client";

import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Check, Clock3, Copy, LayoutGrid, List, Search, Share2, Trash2 } from "lucide-react";

type Kind = "story" | "project" | "poll";
type SearchPreset = { id: string; label: string; q: string; kind: "all" | Kind; category: string; location: string };
type ResultSummary = { kind: Kind; category: string; location: string; date: string };
type Props = {
  query: string; setQuery: (value: string) => void;
  kind: "all" | Kind; setKind: (value: "all" | Kind) => void;
  category: string; setCategory: (value: string) => void;
  location: string; setLocation: (value: string) => void;
  categories: string[]; locations: string[]; results: ResultSummary[];
  sortMode: "newest" | "oldest" | "title"; setSortMode: (value: "newest" | "oldest" | "title") => void;
  period: "all" | "7" | "30" | "365"; setPeriod: (value: "all" | "7" | "30" | "365") => void;
  layout: "grid" | "list"; setLayout: (value: "grid" | "list") => void;
  onClear: () => void;
};

const labels = { all: "همه", story: "روایت", project: "پروژه", poll: "نظرسنجی" };
const STORAGE_KEY = "farhangnama-discovery-presets-v1";
const HISTORY_KEY = "farhangnama-discovery-history-v1";

export function DiscoveryToolkit(props: Props) {
  const [presets, setPresets] = useState<SearchPreset[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const counts = useMemo(() => ({
    all: props.results.length,
    story: props.results.filter((item) => item.kind === "story").length,
    project: props.results.filter((item) => item.kind === "project").length,
    poll: props.results.filter((item) => item.kind === "poll").length,
  }), [props.results]);

  useEffect(() => {
    try {
      const storedPresets = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const storedHistory = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      if (Array.isArray(storedPresets)) setPresets(storedPresets.slice(0, 8));
      if (Array.isArray(storedHistory)) setRecent(storedHistory.filter((item): item is string => typeof item === "string").slice(0, 6));
    } catch { /* Ignore damaged local preferences. */ }
  }, []);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.matches("input, textarea, select, [contenteditable=true]");
      if (event.key === "/" && !typing) {
        event.preventDefault();
        document.getElementById("discover-search-input")?.focus();
      }
      if (event.key === "Escape" && target?.id === "discover-search-input") props.setQuery("");
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [props.setQuery]);

  useEffect(() => {
    const term = props.query.trim();
    if (term.length < 2) return;
    const timer = window.setTimeout(() => {
      setRecent((current) => {
        const next = [term, ...current.filter((item) => item !== term)].slice(0, 6);
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
        return next;
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [props.query]);

  const restore = (preset: SearchPreset) => {
    props.setQuery(preset.q);
    props.setKind(preset.kind);
    props.setCategory(preset.category);
    props.setLocation(preset.location);
  };
  const savePreset = () => {
    const hasFilter = Boolean(props.query.trim()) || props.kind !== "all" || props.category !== "همهٔ موضوع‌ها" || props.location !== "همهٔ مکان‌ها";
    if (!hasFilter) { setNotice("ابتدا یک جست‌وجو یا پالایه انتخاب کن."); return; }
    const label = props.query.trim() || [props.category, props.location, labels[props.kind]].filter((value) => value && !value.startsWith("همه")).join(" · ") || "جست‌وجوی من";
    const next: SearchPreset = { id: Date.now().toString(36), label: label.slice(0, 48), q: props.query, kind: props.kind, category: props.category, location: props.location };
    const updated = [next, ...presets.filter((item) => item.label !== next.label)].slice(0, 8);
    setPresets(updated);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)); } catch { setNotice("ذخیرهٔ محلی در این مرورگر در دسترس نیست."); return; }
    setNotice("جست‌وجو در همین دستگاه ذخیره شد.");
  };
  const removePreset = (id: string) => {
    const updated = presets.filter((item) => item.id !== id);
    setPresets(updated);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)); } catch { /* Ignore storage failures. */ }
  };
  const share = async () => {
    const params = new URLSearchParams();
    if (props.query.trim()) params.set("q", props.query.trim());
    if (props.kind !== "all") params.set("kind", props.kind);
    if (props.category !== "همهٔ موضوع‌ها") params.set("category", props.category);
    if (props.location !== "همهٔ مکان‌ها") params.set("location", props.location);
    if (props.sortMode !== "newest") params.set("sort", props.sortMode);
    if (props.period !== "all") params.set("period", props.period);
    const url = window.location.origin + "/discover" + (params.size ? "?" + params.toString() : "");
    try {
      if (navigator.share) await navigator.share({ title: "جست‌وجوی فرهنگ‌نما", url });
      else { await navigator.clipboard.writeText(url); setNotice("پیوند جست‌وجو کپی شد."); }
    } catch { try { await navigator.clipboard.writeText(url); setNotice("پیوند جست‌وجو کپی شد."); } catch { setNotice("کپی پیوند در این مرورگر ممکن نشد."); } }
  };

  return <section className="discovery-toolkit" aria-label="ابزارهای پیشرفتهٔ جست‌وجو">
    <div className="discovery-toolkit-heading"><div><span>مرکز کشف هوشمند</span><strong>جست‌وجو را دقیق‌تر کن</strong></div><button type="button" onClick={props.onClear}>پاک‌سازی همهٔ پالایه‌ها</button></div>
    <div className="discovery-counts" role="group" aria-label="شمار نتایج هر بخش">
      {(["all", "story", "project", "poll"] as const).map((value) => <button key={value} type="button" className={props.kind === value ? "active" : ""} aria-pressed={props.kind === value} onClick={() => props.setKind(value)}><span>{labels[value]}</span><b>{counts[value].toLocaleString("fa-IR")}</b></button>)}
    </div>
    <div className="discovery-refinements">
      <label>مرتب‌سازی<select value={props.sortMode} onChange={(event) => props.setSortMode(event.target.value as Props["sortMode"])}><option value="newest">جدیدترین</option><option value="oldest">قدیمی‌ترین</option><option value="title">عنوان (الفبا)</option></select></label>
      <label>بازهٔ زمانی<select value={props.period} onChange={(event) => props.setPeriod(event.target.value as Props["period"])}><option value="all">همهٔ زمان‌ها</option><option value="7">۷ روز اخیر</option><option value="30">۳۰ روز اخیر</option><option value="365">یک سال اخیر</option></select></label>
      <div className="discovery-layout-switch" role="group" aria-label="نحوهٔ نمایش"><button type="button" aria-label="نمایش شبکه‌ای" aria-pressed={props.layout === "grid"} className={props.layout === "grid" ? "active" : ""} onClick={() => props.setLayout("grid")}><LayoutGrid size={16}/></button><button type="button" aria-label="نمایش فهرستی" aria-pressed={props.layout === "list"} className={props.layout === "list" ? "active" : ""} onClick={() => props.setLayout("list")}><List size={16}/></button></div>
      <button className="discovery-share" type="button" onClick={() => void share()}><Share2 size={15}/> هم‌رسانی جست‌وجو</button>
      <button className="discovery-save" type="button" onClick={savePreset}><BookmarkPlus size={15}/> ذخیرهٔ این جست‌وجو</button>
    </div>
    {(props.categories.length > 1 || props.locations.length > 1) && <div className="discovery-suggestions"><span><Search size={14}/> پیشنهادهای سریع</span>{props.categories.slice(1, 7).map((value) => <button type="button" key={"c"+value} onClick={() => props.setCategory(value)}>{value}</button>)}{props.locations.slice(1, 4).map((value) => <button type="button" key={"l"+value} onClick={() => props.setLocation(value)}>{value}</button>)}</div>}
    {(recent.length > 0 || presets.length > 0) && <div className="discovery-memory">
      {recent.length > 0 && <div className="discovery-memory-row"><span><Clock3 size={14}/> جست‌وجوهای اخیر</span>{recent.map((term) => <button type="button" key={term} onClick={() => props.setQuery(term)}>{term}</button>)}<button className="discovery-memory-clear" type="button" onClick={() => { setRecent([]); try { localStorage.removeItem(HISTORY_KEY); } catch { /* Ignore. */ } }}>پاک‌کردن</button></div>}
      {presets.length > 0 && <div className="discovery-memory-row"><span><BookmarkPlus size={14}/> جست‌وجوهای ذخیره‌شده</span>{presets.map((preset) => <span className="discovery-preset" key={preset.id}><button type="button" onClick={() => restore(preset)}>{preset.label}</button><button type="button" aria-label={"حذف "+preset.label} onClick={() => removePreset(preset.id)}><Trash2 size={12}/></button></span>)}</div>}
    </div>}
    {notice && <p className="discovery-toolkit-notice" role="status"><Check size={14}/>{notice}<button type="button" onClick={() => setNotice("")}>بستن</button></p>}
    <p className="discovery-shortcut-hint">میان‌بر: کلید <kbd>/</kbd> برای جست‌وجو و <kbd>Esc</kbd> برای پاک‌کردن عبارت</p>
  </section>;
}
