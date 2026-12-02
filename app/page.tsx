"use client";

import { ArrowLeft, ArrowUpLeft, BookOpenText, Check, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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

  return (
    <>
      <div className="site-shell home-feed-mode">
        <div className="site-frame">
          <SiteHeader compact onDonate={openDonation} onQr={() => setQrOpen(true)} />

          <main className="home-feed" id="feed">
            <div className="feed-community-links"><Link href="/projects" className="feed-dialogue-link"><span><BookOpenText size={17} /> پروژه‌های فرهنگی</span><strong>پروژه‌ها و راه مشارکت <ArrowUpLeft size={16} /></strong></Link><Link href="/dialogue" className="feed-dialogue-link"><span><BookOpenText size={17} /> پرسشی داری؟</span><strong>پرسش محرمانه و پیگیری پاسخ <ArrowUpLeft size={16} /></strong></Link></div>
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
              ) : posts.length ? posts.map((post) => (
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
                  <span className="eyebrow">قاب‌های فرهنگ‌نما</span>
                  <h3>{supabaseConfigured ? "هنوز اثری منتشر نشده" : "پیش‌نمایش روایت‌های فرهنگی"}</h3>
                  <p>{supabaseConfigured ? "با انتشار نخستین عکس یا ویدیو، اثر همین‌جا برای تماشا نمایش داده می‌شود." : "عکس‌ها و ویدیوهای کارهای فرهنگی در این فید عمودی نمایش داده می‌شوند."}</p>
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
