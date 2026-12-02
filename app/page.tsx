"use client";

import { ArrowLeft, ArrowUpLeft, BarChart3, BookOpenText, Check, Play, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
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
  const { role } = useSession();
  const [posts, setPosts] = useState<CulturalPost[]>(supabaseConfigured ? [] : demoPosts);
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [feedError, setFeedError] = useState("");
  const [activeCategory, setActiveCategory] = useState("همهٔ روایت‌ها");
  const [donationOpen, setDonationOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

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
        .select("id, title, caption, category, location, media_type, media_url, thumbnail_url, created_at, comments(id, content, created_at, user_id, profiles(display_name, avatar_url)), post_reactions(user_id)")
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
        const row = item as unknown as CulturalPost & { post_reactions?: { user_id: string }[] };
        return {
          ...row,
          comments: [...(row.comments || [])].sort((a, b) => b.created_at.localeCompare(a.created_at)),
          reaction_count: row.post_reactions?.length || 0,
          reaction_user_ids: row.post_reactions?.map((reaction) => reaction.user_id) || [],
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
  const visiblePosts = useMemo(
    () => activeCategory === "همهٔ روایت‌ها" ? posts : posts.filter((post) => post.category === activeCategory),
    [activeCategory, posts],
  );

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
                />
              )) : (
                <div className="feed-empty-card">
                  <span className="empty-orb"><BookOpenText size={23} /></span>
                  <span className="eyebrow">{activeCategory === "همهٔ روایت‌ها" ? "قاب‌های فرهنگ‌نما" : activeCategory}</span>
                  <h3>{posts.length ? "در این دسته روایتی نیست" : supabaseConfigured ? "هنوز اثری منتشر نشده" : "پیش‌نمایش روایت‌های فرهنگی"}</h3>
                  <p>{posts.length ? "دستهٔ دیگری را انتخاب کن تا روایت‌های بیشتری ببینی." : supabaseConfigured ? "با انتشار نخستین عکس یا ویدیو، اثر همین‌جا برای تماشا نمایش داده می‌شود." : "عکس‌ها و ویدیوهای کارهای فرهنگی در این فید عمودی نمایش داده می‌شوند."}</p>
                  {posts.length > 0 && <button className="button button-secondary" type="button" onClick={() => setActiveCategory("همهٔ روایت‌ها")}>دیدن همهٔ روایت‌ها <ArrowLeft size={15} /></button>}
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
