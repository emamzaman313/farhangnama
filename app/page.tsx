"use client";

import { ArrowDown, ArrowLeft, ArrowUpLeft, BarChart3, BookOpenText, Bookmark, Check, Clock3, MapPin, Play, Search, Share2, Sparkles, TrendingUp, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DonationSheet } from "@/components/DonationSheet";
import { PostCard } from "@/components/PostCard";
import { QrModal } from "@/components/QrModal";
import { SiteHeader } from "@/components/SiteHeader";
import { useSession } from "@/components/Providers";
import { demoPosts } from "@/lib/demo";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import type { CulturalPost, SiteSettings } from "@/lib/types";

const initialSettings: SiteSettings = {
  bank_name: "",
  card_holder: "",
  card_number: "",
  iban: "",
  donation_message: "هر همراهی، به یک قدم تازه در محله تبدیل می‌شود.",
  music_url: "",
  music_title: "",
  music_enabled: false,
};

export default function HomePage() {
  const { role, user } = useSession();
  const [posts, setPosts] = useState<CulturalPost[]>(supabaseConfigured ? [] : demoPosts);
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [feedError, setFeedError] = useState("");
  const [activeCategory, setActiveCategory] = useState("همهٔ روایت‌ها");
  const [donationOpen, setDonationOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeLocation, setActiveLocation] = useState("همهٔ مکان‌ها");
  const [sortMode, setSortMode] = useState("newest");
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [savedBusyId, setSavedBusyId] = useState("");
  const [lastStoryId, setLastStoryId] = useState("");
  const [urlReady, setUrlReady] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const loadFeed = useCallback(async () => {
    if (!supabase) {
      setPosts(demoPosts);
      setLoading(false);
      return;
    }

    setLoading(true);
    const [postResult, settingResult] = await Promise.all([
      supabase
        .from("posts")
        .select("id, title, caption, category, location, media_type, media_url, thumbnail_url, created_at, comments(id, content, created_at, user_id, profiles(display_name, avatar_url)), post_reactions(user_id, reaction_type)")
        .eq("published", true)
        .order("created_at", { ascending: false }),
      supabase
        .from("site_settings")
        .select("bank_name, card_holder, card_number, iban, donation_message, music_url, music_title, music_enabled")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (postResult.error) {
      setFeedError("بارگذاری آثار انجام نشد. دوباره تلاش کن.");
      setPosts([]);
    } else {
      const mapped = (postResult.data || []).map((item) => {
        const row = item as unknown as CulturalPost & { post_reactions?: { user_id: string; reaction_type: "like" | "dislike" }[] };
        return {
          ...row,
          comments: [...(row.comments || [])].sort((a, b) => b.created_at.localeCompare(a.created_at)),
          reaction_count: row.post_reactions?.filter((reaction) => reaction.reaction_type === "like").length || 0,
          dislike_count: row.post_reactions?.filter((reaction) => reaction.reaction_type === "dislike").length || 0,
          reaction_user_ids: row.post_reactions?.filter((reaction) => reaction.reaction_type === "like").map((reaction) => reaction.user_id) || [],
          reaction_user_types: row.post_reactions || [],
        };
      });
      setPosts(mapped);
      setFeedError("");
    }

    if (settingResult.data) setSettings(settingResult.data as SiteSettings);
    setLoading(false);
  }, []);

  useEffect(() => { void loadFeed(); }, [loadFeed]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuery(params.get("q") || "");
    setActiveCategory(params.get("category") || "همهٔ روایت‌ها");
    setActiveLocation(params.get("location") || "همهٔ مکان‌ها");
    setSortMode(params.get("sort") || "newest");
    setSavedOnly(params.get("view") === "saved");
    setLastStoryId(window.localStorage.getItem("farhangnama-last-story") || "");
    setUrlReady(true);
  }, []);

  useEffect(() => {
    let active = true;
    if (!supabase || !user) { setSavedPostIds([]); return () => { active = false; }; }
    void (async () => {
      const { data: rows, error } = await supabase.from("saved_stories").select("post_id").eq("user_id", user.id);
      if (active) setSavedPostIds(error ? [] : (rows || []).map((row) => row.post_id));
    })();
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (activeCategory !== "همهٔ روایت‌ها") params.set("category", activeCategory);
    if (activeLocation !== "همهٔ مکان‌ها") params.set("location", activeLocation);
    if (sortMode !== "newest") params.set("sort", sortMode);
    if (savedOnly) params.set("view", "saved");
    const next = params.size ? `/?${params.toString()}` : "/";
    window.history.replaceState(null, "", next);
  }, [activeCategory, activeLocation, query, savedOnly, sortMode, urlReady]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channel = client
      .channel("public-stories-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, () => void loadFeed())
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [loadFeed]);

  const requestSignIn = () => { window.location.href = "/login?mode=signup"; };
  const openDonation = () => setDonationOpen(true);
  const categories = useMemo(
    () => ["همهٔ روایت‌ها", ...Array.from(new Set(posts.map((post) => post.category).filter(Boolean)))],
    [posts],
  );
  const locations = useMemo(() => ["همهٔ مکان‌ها", ...Array.from(new Set(posts.map((post) => post.location.trim()).filter(Boolean)))], [posts]);
  const visiblePosts = useMemo(() => {
    const normalized = normalizeSearch(query);
    return posts.filter((post) => {
      const matchesCategory = activeCategory === "همهٔ روایت‌ها" || post.category === activeCategory;
      const matchesLocation = activeLocation === "همهٔ مکان‌ها" || post.location === activeLocation;
      const matchesSaved = !savedOnly || savedPostIds.includes(post.id);
      const haystack = normalizeSearch(`${post.title} ${post.caption} ${post.category} ${post.location}`);
      return matchesCategory && matchesLocation && matchesSaved && (!normalized || haystack.includes(normalized));
    }).sort((a, b) => sortMode === "oldest" ? a.created_at.localeCompare(b.created_at) : sortMode === "popular" ? (b.reaction_count || 0) - (a.reaction_count || 0) : b.created_at.localeCompare(a.created_at));
  }, [activeCategory, activeLocation, posts, query, savedOnly, savedPostIds, sortMode]);

  const rememberViewedStory = useCallback((postId: string) => {
    setLastStoryId((current) => {
      if (current !== postId) window.localStorage.setItem("farhangnama-last-story", postId);
      return postId;
    });
  }, []);

  const toggleSaved = async (post: CulturalPost) => {
    if (!supabase || !user) { requestSignIn(); return; }
    if (savedBusyId) return;
    const isSaved = savedPostIds.includes(post.id);
    setSavedBusyId(post.id);
    setSavedPostIds((current) => isSaved ? current.filter((id) => id !== post.id) : [...current, post.id]);
    const result = isSaved
      ? await supabase.from("saved_stories").delete().eq("user_id", user.id).eq("post_id", post.id)
      : await supabase.from("saved_stories").insert({ user_id: user.id, post_id: post.id });
    if (result.error) setSavedPostIds((current) => isSaved ? [...current, post.id] : current.filter((id) => id !== post.id));
    setSavedBusyId("");
  };

  const shareDiscovery = async () => {
    try { await navigator.clipboard.writeText(window.location.href); } catch { /* Clipboard may be unavailable in older browsers. */ }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, [contenteditable=true]")) return;
      if (event.key === "/") { event.preventDefault(); searchRef.current?.focus(); return; }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const cards = Array.from(document.querySelectorAll<HTMLElement>(".stories-viewport .story-card"));
      if (!cards.length) return;
      event.preventDefault();
      const current = cards.findIndex((card) => card.getBoundingClientRect().top > -80);
      const next = event.key === "ArrowDown" ? Math.min(cards.length - 1, Math.max(0, current) + 1) : Math.max(0, (current < 0 ? cards.length - 1 : current) - 1);
      cards[next]?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <div className="site-shell home-feed-mode">
        <div className="site-frame">
          <SiteHeader compact onDonate={openDonation} onQr={() => setQrOpen(true)} />

          <main className="home-feed" id="feed">
            <div className="feed-community-links">
              <Link href="/projects" className="feed-dialogue-link"><span><BookOpenText size={17} /> پروژه‌های فرهنگی</span><strong>همراهِ قدم بعدی <ArrowUpLeft size={16} /></strong></Link>
              <Link href="/dialogue" className="feed-dialogue-link"><span><Sparkles size={17} /> پرسشی داری؟</span><strong>گفت‌وگوی محرمانه <ArrowUpLeft size={16} /></strong></Link>
              <Link href="/polls" className="feed-dialogue-link feed-poll-link"><span><BarChart3 size={17} /> نظر جمع</span><strong>در نظرسنجی‌ها شرکت کن <ArrowUpLeft size={16} /></strong></Link>
            </div>
            <div className="feed-discovery-bar">
              <span className="feed-discovery-label"><span className="feed-live-indicator" /> روایت‌ها</span>
              <div className="feed-category-filters" role="group" aria-label="دسته‌بندی روایت‌ها">
                {categories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    className={"feed-category-chip" + (activeCategory === category ? " active" : "")}
                    aria-pressed={activeCategory === category}
                    onClick={() => setActiveCategory(category)}
                  >{category}</button>
                ))}
              </div>
              <span className="feed-item-count">{Intl.NumberFormat("fa-IR").format(visiblePosts.length)} قاب</span>
            </div>
            <section className="story-discovery-tools" aria-label="جست‌وجو و پالایش روایت‌ها">
              <label className="story-search-field"><Search size={16} /><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="جست‌وجو در عنوان، روایت، دسته یا مکان…" aria-label="جست‌وجوی روایت‌ها" /><kbd>/</kbd>{query && <button type="button" aria-label="پاک‌کردن جست‌وجو" onClick={() => setQuery("")}><X size={14} /></button>}</label>
              <label className="story-sort-field"><span>ترتیب</span><select value={sortMode} onChange={(event) => setSortMode(event.target.value)}><option value="newest">تازه‌ترین</option><option value="popular">محبوب‌ترین</option><option value="oldest">قدیمی‌ترین</option></select>{sortMode === "oldest" ? <ArrowDown size={14} /> : <TrendingUp size={14} />}</label>
              <label className="story-location-field"><MapPin size={15} /><select value={activeLocation} onChange={(event) => setActiveLocation(event.target.value)} aria-label="فیلتر بر اساس مکان">{locations.map((location) => <option key={location}>{location}</option>)}</select></label>
              <button type="button" className={"saved-view-toggle" + (savedOnly ? " active" : "")} aria-pressed={savedOnly} onClick={() => setSavedOnly((value) => !value)}><Bookmark size={15} fill={savedOnly ? "currentColor" : "none"} /> ذخیره‌ها <span>{Intl.NumberFormat("fa-IR").format(savedPostIds.length)}</span></button>
              <button type="button" className="discovery-share-button" onClick={() => void shareDiscovery()} aria-label="کپی پیوند این جست‌وجو"><Share2 size={15} /> <span>اشتراک فیلترها</span></button>
            </section>
            {lastStoryId && posts.some((post) => post.id === lastStoryId) && <button type="button" className="continue-story-link" onClick={() => document.getElementById(`story-${lastStoryId}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}><Clock3 size={15} /> ادامه از آخرین روایت <ArrowUpLeft size={14} /></button>}
            {role === "admin" && (
              <Link className="feed-admin-shortcut" href="/admin">
                <span><Check size={13} /></span> انتشار اثر <ArrowUpLeft size={15} />
              </Link>
            )}
            {feedError && (
              <div className="notice notice-error feed-error">
                {feedError}<button type="button" className="text-link" onClick={() => void loadFeed()}>تلاش دوباره</button>
              </div>
            )}

            <div className="stories-viewport" aria-label="فید عمودی عکس‌ها و ویدیوهای فرهنگی">
              {loading ? (
                <div className="feed-loading-card"><span className="spinner" /><p>در حال آماده‌سازی آثار…</p></div>
              ) : visiblePosts.length ? visiblePosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onRequestSignIn={requestSignIn}
                  onDonate={openDonation}
                  onCommentSubmitted={() => void loadFeed()}
                  saved={savedPostIds.includes(post.id)}
                  onToggleSaved={(item) => void toggleSaved(item)}
                  onViewed={rememberViewedStory}
                />
              )) : (
                <div className="feed-empty-card">
                  <span className="empty-orb"><BookOpenText size={23} /></span>
                  <span className="eyebrow">{activeCategory === "همهٔ روایت‌ها" ? "قاب‌های فرهنگ‌نما" : activeCategory}</span>
                  <h3>{posts.length ? savedOnly ? "هنوز روایتی ذخیره نکرده‌ای" : "روایتی با این فیلتر پیدا نشد" : supabaseConfigured ? "هنوز اثری منتشر نشده" : "پیش‌نمایش روایت‌های فرهنگی"}</h3>
                  <p>{posts.length ? savedOnly ? "با زدن نشانک روی هر روایت، آن را برای دیدن دوباره اینجا نگه دار." : "عبارت جست‌وجو یا فیلترها را تغییر بده تا روایت‌های بیشتری ببینی." : supabaseConfigured ? "با انتشار نخستین عکس یا ویدیو، اثر همین‌جا برای تماشا نمایش داده می‌شود." : "عکس‌ها و ویدیوهای کارهای فرهنگی در این فید عمودی نمایش داده می‌شوند."}</p>
                  {(query || activeLocation !== "همهٔ مکان‌ها" || activeCategory !== "همهٔ روایت‌ها" || savedOnly) && <button className="button button-secondary" type="button" onClick={() => { setQuery(""); setActiveLocation("همهٔ مکان‌ها"); setActiveCategory("همهٔ روایت‌ها"); setSavedOnly(false); }}>پاک‌کردن پالایه‌ها <X size={15} /></button>}
                  {role === "admin" && (
                    <Link className="button button-primary" href="/admin"><Play size={16} /> انتشار اولین اثر <ArrowLeft size={16} /></Link>
                  )}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
      <DonationSheet open={donationOpen} onClose={() => setDonationOpen(false)} settings={settings} />
      <QrModal open={qrOpen} onClose={() => setQrOpen(false)} />
    </>
  );
}

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase("fa-IR").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u064B-\u065F\u0670]/g, "").trim();
}
