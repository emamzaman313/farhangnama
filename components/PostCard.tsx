"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Download,
  FileText,
  Headphones,
  Maximize,
  Menu,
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
  ThumbsDown,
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
  const storyCardRef = useRef<HTMLElement>(null);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [likes, setLikes] = useState(post.reaction_count || 0);
  const [dislikes, setDislikes] = useState(post.dislike_count || 0);
  const [reactionPending, setReactionPending] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [brokenImage, setBrokenImage] = useState(false);
  const [portraitImageRatio, setPortraitImageRatio] = useState<number | null>(null);
  const [portraitCardWidth, setPortraitCardWidth] = useState<number | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const [mediaActionNotice, setMediaActionNotice] = useState("");
  const mediaMenuRef = useRef<HTMLDivElement>(null);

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
    const ownReaction = user ? post.reaction_user_types?.find((reaction) => reaction.user_id === user.id)?.reaction_type : undefined;
    setLiked(ownReaction === "like");
    setDisliked(ownReaction === "dislike");
  }, [post.reaction_user_types, user]);

  useEffect(() => {
    setLikes(post.reaction_count || 0);
    setDislikes(post.dislike_count || 0);
  }, [post.dislike_count, post.reaction_count]);

  useEffect(() => {
    const card = storyCardRef.current;
    const viewport = card?.closest<HTMLElement>(".stories-viewport");
    const media = card?.querySelector<HTMLElement>(".story-media-wrap");
    if (!card || !viewport || !media || !portraitImageRatio) {
      setPortraitCardWidth(null);
      return;
    }

    let frame = 0;
    const measure = () => {
      const cardStyle = getComputedStyle(card);
      const viewportStyle = getComputedStyle(viewport);
      const fixedContentHeight = Array.from(card.children)
        .filter((child) => child !== media)
        .reduce((height, child) => {
          const element = child as HTMLElement;
          const style = getComputedStyle(element);
          return height + element.getBoundingClientRect().height + (parseFloat(style.marginBlockStart) || 0) + (parseFloat(style.marginBlockEnd) || 0);
        }, 0);
      const rowGap = parseFloat(cardStyle.rowGap) || 0;
      const cardPadding = (parseFloat(cardStyle.paddingBlockStart) || 0) + (parseFloat(cardStyle.paddingBlockEnd) || 0);
      const viewportPadding = (parseFloat(viewportStyle.paddingBlockStart) || 0) + (parseFloat(viewportStyle.paddingBlockEnd) || 0);
      const availableMediaHeight = Math.max(100, viewport.clientHeight - fixedContentHeight - rowGap * Math.max(0, card.children.length - 1) - cardPadding - viewportPadding - 12);
      const maxCardWidth = Math.max(1, viewport.clientWidth - (parseFloat(viewportStyle.paddingInlineStart) || 0) - (parseFloat(viewportStyle.paddingInlineEnd) || 0) - 20);
      const nextWidth = Math.round(Math.min(maxCardWidth, availableMediaHeight * portraitImageRatio));
      setPortraitCardWidth((current) => current === nextWidth ? current : nextWidth);
    };
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(viewport);
    measure();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [portraitImageRatio, post.id]);

  useEffect(() => {
    if (!mediaMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!mediaMenuRef.current?.contains(event.target as Node)) setMediaMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMediaMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [mediaMenuOpen]);

  const toggleReaction = async (type: "like" | "dislike") => {
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (!supabase || reactionPending || post.demo) return;
    const previousType = liked ? "like" : disliked ? "dislike" : null;
    const nextType = previousType === type ? null : type;
    setReactionPending(true);
    setLiked(nextType === "like");
    setDisliked(nextType === "dislike");
    setLikes((current) => Math.max(0, current + (nextType === "like" ? 1 : 0) - (previousType === "like" ? 1 : 0)));
    setDislikes((current) => Math.max(0, current + (nextType === "dislike" ? 1 : 0) - (previousType === "dislike" ? 1 : 0)));
    try {
      const reaction = supabase.from("post_reactions");
      const { error } = previousType
        ? nextType
          ? await reaction.update({ reaction_type: nextType }).eq("post_id", post.id).eq("user_id", user.id)
          : await reaction.delete().eq("post_id", post.id).eq("user_id", user.id)
        : nextType
          ? await reaction.insert({ post_id: post.id, user_id: user.id, reaction_type: nextType })
          : { error: null };
      if (error) throw error;
    } catch {
      setLiked(previousType === "like");
      setDisliked(previousType === "dislike");
      setLikes(post.reaction_count || 0);
      setDislikes(post.dislike_count || 0);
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
    setMediaMenuOpen(false);
    const url = window.location.origin + "/story/" + post.id;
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
      router.push("/story/" + post.id);
    }
  };

  const downloadMedia = async () => {
    setMediaMenuOpen(false);
    if (post.media_url.startsWith("/api/media/")) {
      const anchor = document.createElement("a");
      anchor.href = post.media_url + "?download=1";
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return;
    }
    try {
      const response = await fetch(post.media_url);
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      const extension = blobExtension(blob.type || response.headers.get("content-type") || "");
      anchor.download = (post.title.trim() || "farhangnama") + "." + extension;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      window.open(post.media_url, "_blank", "noopener,noreferrer");
      setMediaActionNotice("فایل در زبانهٔ تازه باز شد؛ از آنجا می‌توانی ذخیره‌اش کنی.");
      window.setTimeout(() => setMediaActionNotice(""), 5000);
    }
  };

  const toggleFullscreen = async () => {
    setMediaMenuOpen(false);
    const media = document.getElementById("story-" + post.id)?.querySelector<HTMLImageElement | HTMLVideoElement>(".story-media");
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (media?.requestFullscreen) await media.requestFullscreen();
    } catch {
      setMediaActionNotice("تمام‌صفحه در این مرورگر در دسترس نیست.");
      window.setTimeout(() => setMediaActionNotice(""), 4000);
    }
  };

  const copyMediaLink = async () => {
    setMediaMenuOpen(false);
    const mediaUrl = post.media_url.startsWith("/")
      ? window.location.origin + post.media_url
      : post.media_url;
    try {
      await navigator.clipboard.writeText(mediaUrl);
      setMediaActionNotice("نشانی رسانه کپی شد.");
      window.setTimeout(() => setMediaActionNotice(""), 3000);
    } catch {
      setMediaActionNotice("کپی نشانی در این مرورگر در دسترس نیست.");
      window.setTimeout(() => setMediaActionNotice(""), 4000);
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

  const storyTopline = <div className="story-topline">
    <div className="story-brand-chip">
      <span className="story-avatar">ف</span>
      <span><b>فرهنگ‌نما</b><small>{localDate.format(new Date(post.created_at))}</small></span>
    </div>
    <span className="story-category">{post.category}</span>
    {post.demo && post.media_type === "image" && <span className="preview-badge story-preview-inline">پیش‌نمایشِ نمونه</span>}
    <div className="story-media-menu" ref={mediaMenuRef}>
      <button className="story-menu-trigger" type="button" aria-label="ابزارهای تصویر" aria-haspopup="menu" aria-expanded={mediaMenuOpen} onClick={() => setMediaMenuOpen((open) => !open)}><Menu size={19} /></button>
      {mediaMenuOpen && <div className="story-media-menu-panel" role="menu" aria-label="ابزارهای تصویر">
        <button type="button" role="menuitem" onClick={() => void sharePost()}><Share2 size={16} /> هم‌رسانی روایت</button>
        <button type="button" role="menuitem" onClick={() => void downloadMedia()}><Download size={16} /> دانلود {post.media_type === "video" ? "ویدیو" : post.media_type === "audio" ? "صوت" : post.media_type === "image" ? "تصویر" : "فایل"}</button>
        <button type="button" role="menuitem" onClick={() => void copyMediaLink()}><Copy size={16} /> کپی نشانی رسانه</button>
        <button type="button" role="menuitem" onClick={() => void toggleFullscreen()}><Maximize size={16} /> نمایش تمام‌صفحه</button>
        <button type="button" role="menuitem" className={saved ? "is-selected" : ""} onClick={() => { setMediaMenuOpen(false); onToggleSaved(post); }}><Bookmark size={16} fill={saved ? "currentColor" : "none"} /> {saved ? "برداشتن از ذخیره‌ها" : "ذخیره برای بعد"}</button>
        <button type="button" role="menuitem" className={disliked ? "is-selected" : ""} onClick={() => { setMediaMenuOpen(false); void toggleReaction("dislike"); }} disabled={post.demo || reactionPending}><ThumbsDown size={16} /> {disliked ? "برداشتن نپسند" : "نپسندیدن"}{dislikes > 0 && <small>{Intl.NumberFormat("fa-IR").format(dislikes)}</small>}</button>
      </div>}
    </div>
  </div>;

  const storyInteractions = <div className="story-interactions">
    <button className={"story-action" + (liked ? " is-liked" : "")} type="button" onClick={() => void toggleReaction("like")} aria-label={liked ? "برداشتن پسند" : "پسندیدن"} aria-busy={reactionPending} disabled={reactionPending}>
      <span className="story-action-icon"><Heart size={20} fill={liked ? "currentColor" : "none"} /></span>
      <small>{likes ? Intl.NumberFormat("fa-IR").format(likes) : "پسند"}</small>
    </button>
    <button className="story-action" type="button" onClick={() => setCommentsOpen(true)} aria-label="دیدن نظرها">
      <span className="story-action-icon"><MessageCircle size={20} /></span>
      <small>{Intl.NumberFormat("fa-IR").format(post.comments?.length || 0)} نظر</small>
    </button>
    <button className="story-action story-action-heart" type="button" onClick={onDonate} aria-label="حمایت از کارهای فرهنگی">
      <span className="story-action-icon"><HeartHandshake size={19} /></span>
      <small>حمایت</small>
    </button>
  </div>;

  const storyCaption = (showVideoControls: boolean) => <div className="story-caption">
    {post.location && <span className="story-location"><MapPin size={13} /> {post.location}</span>}
    <h3>{post.title}</h3>
    <p>{post.caption}</p>
    {showVideoControls && <div className="story-video-controls" onClick={(event) => event.stopPropagation()}>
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
    </div>}
  </div>;

  return (
    <>
      <article ref={storyCardRef} id={"story-" + post.id} className={"story-card" + (post.demo ? " story-demo" : "") + (post.media_type === "image" ? " story-card-image" : "") + (post.media_type === "audio" ? " story-card-audio" : "") + (post.media_type === "file" ? " story-card-file" : "") + (portraitImageRatio ? " story-card-portrait" : "")} style={portraitCardWidth ? { width: portraitCardWidth } : undefined}>
        {post.media_type === "image" && storyTopline}
        <div className={"story-media-wrap" + (post.media_type === "image" ? " story-image-wrap" : "")} style={portraitImageRatio ? { aspectRatio: portraitImageRatio } : undefined}>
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
          ) : post.media_type === "image" ? (
            !brokenImage ? (
              <img className="story-media" src={post.media_url} alt={post.title} onLoad={(event) => {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                setPortraitImageRatio(naturalHeight > naturalWidth ? naturalWidth / naturalHeight : null);
              }} onError={() => setBrokenImage(true)} />
            ) : (
              <div className="story-art-fallback">
                <span className="fallback-sun" />
                <span className="fallback-line" />
                <span className="fallback-caption">روایتِ یک کارِ خوب</span>
              </div>
            )
          ) : post.media_type === "audio" ? (
            <div className="story-file-stage story-audio-stage">
              <span className="story-file-emblem"><Headphones size={38} /></span>
              <span className="story-file-kind">رسانهٔ صوتی</span>
              <h3>{post.title}</h3>
              <p>{post.media_file_name || post.media_mime_type || "فایل صوتی"}</p>
              <audio className="story-audio-player" controls preload="metadata" src={post.media_url}>
                پخش صوت در این مرورگر پشتیبانی نمی‌شود.
              </audio>
              <small>{formatMediaSize(post.media_size)}</small>
            </div>
          ) : (
            <div className="story-file-stage">
              <span className="story-file-emblem"><FileText size={38} /></span>
              <span className="story-file-kind">پیوست روایت</span>
              <h3>{post.title}</h3>
              <p className="story-file-name">{post.media_file_name || "فایل پیوست"}</p>
              <small>{post.media_mime_type || "قالب ناشناخته"} · {formatMediaSize(post.media_size)}</small>
              <a className="story-file-download" href={post.media_url + "?download=1"} rel="nofollow">
                <Download size={16} /> دریافت فایل
              </a>
            </div>
          )}

          {(post.media_type === "video" || post.media_type === "audio" || post.media_type === "file") && storyTopline}

          {post.demo && post.media_type === "video" && <span className="preview-badge">پیش‌نمایشِ نمونه</span>}

          {post.media_type === "video" && (
            <button className="video-center-play" type="button" onClick={() => void toggleVideo()} aria-label={playing ? "مکث ویدیو" : "پخش ویدیو"}>
              {playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
            </button>
          )}

          {post.media_type === "video" && storyInteractions}

          {post.media_type === "video" && <div className="story-gradient" />}
          {mediaActionNotice && post.media_type === "video" && <span className="story-media-notice" role="status">{mediaActionNotice}</span>}
          {post.media_type === "video" && storyCaption(true)}
          {post.media_type === "video" && <span className="story-index">{String(post.demo ? "۰" + (post.id === "sample-one" ? "۱" : post.id === "sample-two" ? "۲" : "۳") : "۰۱")}</span>}
        </div>
        {post.media_type === "image" && storyCaption(false)}
        {post.media_type === "image" && storyInteractions}
        {(post.media_type === "audio" || post.media_type === "file") && storyInteractions}
        {(post.media_type === "audio" || post.media_type === "file") && <div className="story-attachment-caption">{storyCaption(false)}</div>}
        {mediaActionNotice && (post.media_type === "image" || post.media_type === "audio" || post.media_type === "file") && <span className="story-media-notice story-image-notice" role="status">{mediaActionNotice}</span>}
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

function blobExtension(mimeType: string) {
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("gif")) return "gif";
  if (mimeType.includes("avif")) return "avif";
  if (mimeType.startsWith("video/")) return mimeType.split("/")[1]?.split(";")[0] || "mp4";
  return "jpg";
}


function formatMediaSize(size?: number | null) {
  if (!size || !Number.isFinite(size) || size <= 0) return "اندازه نامشخص";
  if (size < 1024 * 1024) return Intl.NumberFormat("fa-IR").format(Math.ceil(size / 1024)) + " کیلوبایت";
  return Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(size / (1024 * 1024)) + " مگابایت";
}
