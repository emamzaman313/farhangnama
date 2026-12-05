"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpenText, MapPin } from "lucide-react";
import { PostCard } from "@/components/PostCard";
import { useSession } from "@/components/Providers";
import { SiteHeader } from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";
import type { CulturalPost } from "@/lib/types";

type RelatedStory = Pick<CulturalPost, "id" | "title" | "category" | "location" | "media_type" | "media_url" | "media_parts" | "media_file_name" | "media_mime_type" | "thumbnail_url" | "created_at">;

export function StoryPageClient({ story, related }: { story: CulturalPost; related: RelatedStory[] }) {
  const { user } = useSession();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { window.localStorage.setItem("farhangnama-last-story", story.id); }, [story.id]);
  useEffect(() => {
    let active = true;
    if (!supabase || !user) { setSaved(false); return () => { active = false; }; }
    void supabase.from("saved_stories").select("post_id").eq("user_id", user.id).eq("post_id", story.id).maybeSingle().then(({ data }) => { if (active) setSaved(Boolean(data)); });
    return () => { active = false; };
  }, [story.id, user]);
  const toggleSaved = async () => {
    if (!user || !supabase) { window.location.href = "/login?mode=signup"; return; }
    if (saving) return;
    const next = !saved;
    setSaved(next);
    setSaving(true);
    try {
      const result = next
        ? await supabase.from("saved_stories").insert({ user_id: user.id, post_id: story.id })
        : await supabase.from("saved_stories").delete().eq("user_id", user.id).eq("post_id", story.id);
      if (result.error) setSaved(!next);
    } catch { setSaved(!next); }
    finally { setSaving(false); }
  };
  const openHome = () => { window.location.href = `/?story=${encodeURIComponent(story.id)}#feed`; };
  return <main className="site-shell home-feed-mode story-detail-page"><div className="site-frame">
    <SiteHeader compact onDonate={openHome} onQr={openHome} />
    <nav className="story-breadcrumb" aria-label="مسیر صفحه"><Link href="/">روایت‌ها</Link><ArrowRight size={14} aria-hidden="true"/><span>{story.title}</span></nav>
    <div className="story-detail-heading"><span className="story-detail-kicker"><BookOpenText size={15}/> روایت فرهنگی</span><h1>{story.title}</h1><div className="story-detail-meta">{story.category && <span>{story.category}</span>}{story.location && <span><MapPin size={14}/>{story.location}</span>}<time dateTime={story.created_at}>{new Date(story.created_at).toLocaleDateString("fa-IR", { year: "numeric", month: "long", day: "numeric" })}</time></div></div>
    <section className="stories-viewport story-detail-viewport" aria-label="روایت کامل">
      <PostCard post={story} onRequestSignIn={() => { window.location.href = "/login?mode=signup"; }} onDonate={openHome} onCommentSubmitted={() => window.location.reload()} saved={saved} onToggleSaved={() => void toggleSaved()} onViewed={() => undefined} onDeleted={() => window.location.assign("/")}/>
    </section>
    <div className="story-back-link"><Link className="button button-outline" href={`/?story=${encodeURIComponent(story.id)}#feed`}>بازگشت به فید روایت‌ها <ArrowRight size={15}/></Link></div>
    {related.length > 0 && <section className="related-stories"><div className="related-stories-heading"><span>ادامهٔ گشت‌وگذار</span><h2>روایت‌های هم‌موضوع</h2><p>چند روایت دیگر از دستهٔ «{story.category}»</p></div><div className="related-stories-grid">{related.map((item)=><Link className="related-story-card" href={`/story/${item.id}`} key={item.id}>{item.thumbnail_url || (item.media_type === "image" && (item.media_parts?.length || 0) <= 1) ? <img src={item.thumbnail_url || item.media_url} alt="" loading="lazy"/> : <span className="related-story-placeholder"><BookOpenText size={20}/></span>}<span className="related-story-copy"><small>{item.location || item.category}</small><strong>{item.title}</strong></span></Link>)}</div></section>}
  </div></main>;
}
