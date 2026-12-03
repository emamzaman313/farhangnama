"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Heart,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Pause,
  Play,
  Send,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";
import type { CulturalPost } from "@/lib/types";

const localDate = new Intl.DateTimeFormat("fa-IR", { month: "long", day: "numeric" });

export function PostCard({
  post,
  onRequestSignIn,
  onDonate,
  onCommentSubmitted,
  saved,
  onToggleSaved,
  onViewed,
}: {
  post: CulturalPost;
  onRequestSignIn: () => void;
  onDonate: () => void;
  onCommentSubmitted: () => void;
  saved: boolean;
  onToggleSaved: (post: CulturalPost) => void;
  onViewed: (postId: string) => void;
}) {
  const router = useRouter();
  const { user, profile } = useSession();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(post.reaction_count || 0);
  const [reactionPending, setReactionPending] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [brokenImage, setBrokenImage] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [commentError, setCommentError] = useState("");

  useEffect(() => {
    const article = document.getElementById("story-" + post.id);
    if (!article) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6) onViewed(post.id);
    }, { threshold: [0.6] });
    observer.observe(article);
    return () => observer.disconnect();
  }, [onViewed, post.id]);

  useEffect(() => {
    if (user && post.reaction_user_ids) {
      setLiked(post.reaction_user_ids.includes(user.id));
    }
  }, [post.reaction_user_ids, user]);

  useEffect(() => {
    setLikes(post.reaction_count || 0);
  }, [post.reaction_count]);

  const toggleLike = async () => {
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (!supabase || reactionPending) return;
    const next = !liked;
    setReactionPending(true);
    setLiked(next);
    setLikes((current) => Math.max(0, current + (next ? 1 : -1)));
    try {
      const { error } = next
        ? await supabase.from("post_reactions").insert({ post_id: post.id, user_id: user.id })
        : await supabase.from("post_reactions").delete().eq("post_id", post.id).eq("user_id", user.id);
      if (error) throw error;
    } catch {
      setLiked(!next);
      setLikes((current) => Math.max(0, current + (next ? -1 : 1)));
    } finally {
      setReactionPending(false);
    }
  };

  const toggleVideo = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      try {
        await video.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const seekVideo = (amount: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + amount));
  };

  const sharePost = async () => {
    const url = window.location.origin + "/#story-" + post.id;
    if (navigator.share) {
      try {
        await navigator.share({ title: post.title, text: post.caption, url });
        return;
      } catch {
        // The user closed the native share sheet.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      router.push("/#story-" + post.id);
    }
  };

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCommentError("");
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (!supabase) return;
    const content = comment.trim();
    if (!content) return;
    setSending(true);
    const { error } = await supabase.from("comments").insert({
      post_id: post.id,
      user_id: user.id,
      content,
    });
    setSending(false);
    if (error) {
      setCommentError("نظر ارسال نشد. کمی بعد دوباره امتحان کن.");
      return;
    }
    setSent(true);
    setComment("");
    onCommentSubmitted();
  };

  return (
    <>
      <article id={"story-" + post.id} className={"story-card" + (post.demo ? " story-demo" : "")}>
        <div className="story-media-wrap">
          <div className="story-media-backdrop" />
          {post.media_type === "video" ? (
            <video
              ref={videoRef}
              className="story-media"
              src={post.media_url}
              poster={post.thumbnail_url || undefined}
              preload="metadata"
              playsInline
              muted={muted}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onLoadedMetadata={(event) => setVideoDuration(event.currentTarget.duration)}
              onTimeUpdate={(event) => setVideoTime(event.currentTarget.currentTime)}
            />
          ) : !brokenImage ? (
            <img className="story-media" src={post.media_url} alt={post.title} onError={() => setBrokenImage(true)} />
          ) : (
            <div className="story-art-fallback">
              <span className="fallback-sun" />
              <span className="fallback-line" />
              <span className="fallback-caption">روایتِ یک کارِ خوب</span>
            </div>
          )}

          <div className="story-topline">
            <div className="story-brand-chip">
              <span className="story-avatar">ف</span>
              <span><b>فرهنگ‌نما</b><small>{localDate.format(new Date(post.created_at))}</small></span>
            </div>
            <span className="story-category">{post.category}</span>
          </div>

          {post.demo && <span className="preview-badge">پیش‌نمایشِ نمونه</span>}

          {post.media_type === "video" && (
            <button className="video-center-play" type="button" onClick={() => void toggleVideo()} aria-label={playing ? "مکث ویدیو" : "پخش ویدیو"}>
              {playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
            </button>
          )}

          <div className="story-interactions">
            <button className={"story-action" + (liked ? " is-liked" : "")} type="button" onClick={() => void toggleLike()} aria-label={liked ? "برداشتن پسند" : "پسندیدن"} aria-busy={reactionPending} disabled={reactionPending}>
              <span className="story-action-icon"><Heart size={20} fill={liked ? "currentColor" : "none"} /></span>
              <small>{likes ? Intl.NumberFormat("fa-IR").format(likes) : "پسند"}</small>
            </button>
            <button className="story-action" type="button" onClick={() => setCommentsOpen(true)} aria-label="دیدن نظرها">
              <span className="story-action-icon"><MessageCircle size={20} /></span>
              <small>{Intl.NumberFormat("fa-IR").format(post.comments?.length || 0)} نظر</small>
            </button>
            <button className="story-action" type="button" onClick={() => void sharePost()} aria-label="اشتراک‌گذاری روایت">
              <span className="story-action-icon"><Share2 size={19} /></span>
              <small>هم‌رسانی</small>
            </button>
            <button className={"story-action story-action-save" + (saved ? " is-saved" : "")} type="button" onClick={() => onToggleSaved(post)} aria-label={saved ? "حذف از روایت‌های ذخیره‌شده" : "ذخیرهٔ روایت برای بعد"} aria-pressed={saved}>
              <span className="story-action-icon"><Bookmark size={19} fill={saved ? "currentColor" : "none"} /></span>
              <small>{saved ? "ذخیره شد" : "ذخیره"}</small>
            </button>
            <button className="story-action story-action-heart" type="button" onClick={onDonate} aria-label="حمایت از کارهای فرهنگی">
              <span className="story-action-icon"><HeartHandshake size={19} /></span>
              <small>حمایت</small>
            </button>
          </div>

          <div className="story-gradient" />
          <div className="story-caption">
            {post.location && <span className="story-location"><MapPin size={13} /> {post.location}</span>}
            <h3>{post.title}</h3>
            <p>{post.caption}</p>
            {post.media_type === "video" && (
              <div className="story-video-controls" onClick={(event) => event.stopPropagation()}>
                <button type="button" onClick={() => seekVideo(-10)} aria-label="۱۰ ثانیه عقب"><SkipBack size={14} /><span>۱۰</span></button>
                <button type="button" onClick={() => void toggleVideo()} aria-label={playing ? "مکث" : "پخش"}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
                <input
                  aria-label="جایگاه ویدیو"
                  type="range"
                  min="0"
                  max={videoDuration || 0}
                  value={Math.min(videoTime, videoDuration || 0)}
                  onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    if (videoRef.current) videoRef.current.currentTime = value;
                  }}
                />
                <button type="button" onClick={() => seekVideo(10)} aria-label="۱۰ ثانیه جلو"><SkipForward size={14} /><span>۱۰</span></button>
                <button type="button" onClick={() => {
                  setMuted((value) => {
                    if (videoRef.current) videoRef.current.muted = !value;
                    return !value;
                  });
                }} aria-label={muted ? "فعال کردن صدای ویدیو" : "بی‌صدا کردن ویدیو"}>{muted ? <VolumeX size={14} /> : <Volume2 size={14} />}</button>
                <span className="video-time">{mediaClock(videoTime)}</span>
              </div>
            )}
          </div>
          <span className="story-index">{String(post.demo ? "۰" + (post.id === "sample-one" ? "۱" : post.id === "sample-two" ? "۲" : "۳") : "۰۱")}</span>
        </div>
        <div className="story-card-footer">
          <div className="footer-community">
            <span className="tiny-avatar one">س</span><span className="tiny-avatar two">م</span><span className="tiny-avatar three">ر</span>
            <span>{post.demo ? "روایت نمونه برای نمایش" : "این روایت را با هم ببینیم"}</span>
          </div>
          <button className="quick-comment" type="button" onClick={() => setCommentsOpen(true)}>یک نظر بنویس <ArrowLeft size={14} /></button>
        </div>
      </article>

      {commentsOpen && (
        <div className="modal-scrim story-comment-scrim" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCommentsOpen(false);
        }}>
          <section className="comments-panel modal-panel" role="dialog" aria-modal="true" aria-labelledby={"comments-title-" + post.id}>
            <div className="comments-panel-head">
              <div><span className="modal-kicker"><MessageCircle size={15} /> گفت‌وگو با احترام</span><h2 id={"comments-title-" + post.id}>نظرهای این روایت</h2></div>
              <button className="icon-button" type="button" aria-label="بستن" onClick={() => setCommentsOpen(false)}><X size={18} /></button>
            </div>
            <div className="comments-scroll">
              {(post.comments || []).length ? post.comments?.map((item) => (
                <div className="comment-item" key={item.id}>
                  <span className="comment-avatar">{item.profiles?.avatar_url ? <img src={item.profiles.avatar_url} alt="" /> : (item.profiles?.display_name?.[0] || "ه")}</span>
                  <div><strong>{item.profiles?.display_name || "همراه فرهنگ"}</strong><p>{item.content}</p><small>{localDate.format(new Date(item.created_at))}</small></div>
                </div>
              )) : (
                <div className="comments-empty">
                  <span className="empty-orb"><Sparkles size={22} /></span>
                  <strong>{post.demo ? "این یک پیش‌نمایش نمایشی است" : "هنوز گفت‌وگویی شکل نگرفته"}</strong>
                  <p>{post.demo ? "با انتشار اولین روایت، نظرهای واقعی اعضا اینجا دیده می‌شود." : "اولین کسی باش که با یک جملهٔ مهربان، این گفت‌وگو را آغاز می‌کند."}</p>
                </div>
              )}
            </div>
            {sent && <div className="notice notice-success comment-pending"><Check size={16} /> نظرت رسید؛ پس از بررسی مدیر منتشر می‌شود.</div>}
            {commentError && <div className="notice notice-error">{commentError}</div>}
            <form className="comment-compose" onSubmit={submitComment}>
              <span className="compose-avatar">{profile?.display_name?.[0] || "م"}</span>
              <input
                value={comment}
                onChange={(event) => { setComment(event.target.value); setSent(false); }}
                placeholder={user ? "یک جملهٔ مهربان بنویس..." : "برای نوشتن نظر وارد شو"}
                maxLength={1200}
                disabled={!user || post.demo}
              />
              {user && !post.demo ? (
                <button className="send-comment" type="submit" disabled={sending || !comment.trim()} aria-label="ارسال نظر">
                  {sending ? <span className="spinner" /> : <Send size={16} />}
                </button>
              ) : post.demo ? (
                <button className="send-comment" type="button" disabled aria-label="نظر در پیش‌نمایش غیرفعال است"><MessageCircle size={15} /></button>
              ) : (
                <button className="send-comment" type="button" aria-label="ورود به حساب" onClick={onRequestSignIn}><ArrowLeft size={16} /></button>
              )}
            </form>
            {post.demo && <p className="comment-mock-note">برای ثبت نظر، یک روایت واقعی از مدیر لازم است.</p>}
          </section>
        </div>
      )}
    </>
  );
}

function mediaClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "۰:۰۰";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60).toString().padStart(2, "0");
  return (minutes ? String(minutes) : "۰") + ":" + rest;
}
