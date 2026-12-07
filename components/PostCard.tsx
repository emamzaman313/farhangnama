"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Download,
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
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";
import type { CulturalPost } from "@/lib/types";
import "./MediaExperience.css";
import { OrbitalLoader } from "@/components/OrbitalLoader";

const localDate = new Intl.DateTimeFormat("fa-IR", { month: "long", day: "numeric" });
const formatNumber = (value: number) => new Intl.NumberFormat("fa-IR").format(value);

export function PostCard({
  post,
  onRequestSignIn,
  onDonate,
  onCommentSubmitted,
  saved,
  onToggleSaved,
  onViewed,
  onDeleted,
}: {
  post: CulturalPost;
  onRequestSignIn: () => void;
  onDonate: () => void;
  onCommentSubmitted: () => void;
  saved: boolean;
  onToggleSaved: (post: CulturalPost) => void;
  onViewed: (postId: string) => void;
  onDeleted: (postId: string) => void;
}) {
  const router = useRouter();
  const { user, profile, role } = useSession();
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
  const [videoNearViewport, setVideoNearViewport] = useState(false);
  const [thumbnailNearViewport, setThumbnailNearViewport] = useState(false);
  const [cardRevealed, setCardRevealed] = useState(false);
  const [videoBuffering, setVideoBuffering] = useState(false);
  const [activePartIndex, setActivePartIndex] = useState(0);
  const [assembledMediaUrl, setAssembledMediaUrl] = useState("");
  const [mediaPartsLoading, setMediaPartsLoading] = useState(false);
  const [mediaPartsError, setMediaPartsError] = useState("");
  const autoplayNextPartRef = useRef(false);
  const [brokenImage, setBrokenImage] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [portraitImageRatio, setPortraitImageRatio] = useState<number | null>(null);
  const [portraitCardWidth, setPortraitCardWidth] = useState<number | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const [mediaActionNotice, setMediaActionNotice] = useState("");
  const [deletingPost, setDeletingPost] = useState(false);
  const isAdmin = role === "admin";
  const mediaMenuRef = useRef<HTMLDivElement>(null);
  const mediaParts = post.media_parts?.length ? post.media_parts : [{ url: post.media_url, filename: post.media_file_name || post.title, mime_type: post.media_mime_type || "", size: 0, index: 1, total: 1 }];
  const activeMediaPart = mediaParts[Math.min(activePartIndex, mediaParts.length - 1)];
  const hasMultipleVideoParts = post.media_type === "video" && mediaParts.length > 1;

  useEffect(() => {
    setActivePartIndex(0);
    setPlaying(false);
    setVideoTime(0);
    setVideoDuration(0);
    setVideoBuffering(false);
    setImageLoading(true);
    setBrokenImage(false);
    setMediaPartsError("");
    autoplayNextPartRef.current = false;
  }, [post.id]);

  useEffect(() => {
    if (post.media_type === "video" || mediaParts.length <= 1 || (post.media_type !== "image" && post.media_type !== "audio")) return;
    let alive = true;
    let objectUrl = "";
    setMediaPartsLoading(true);
    setMediaPartsError("");
    void (async () => {
      try {
        const blobs: Blob[] = [];
        for (const part of mediaParts) {
          const response = await fetch(part.url);
          if (!response.ok) throw new Error("بازیابی بخش رسانه ناموفق بود.");
          blobs.push(await response.blob());
        }
        const blob = new Blob(blobs, { type: post.media_mime_type || mediaParts[0]?.mime_type || "application/octet-stream" });
        objectUrl = URL.createObjectURL(blob);
        if (alive) setAssembledMediaUrl(objectUrl);
      } catch {
        if (alive) setMediaPartsError("بارگذاری همهٔ بخش‌های فایل ممکن نشد؛ اتصال را بررسی کن.");
      } finally {
        if (alive) setMediaPartsLoading(false);
      }
    })();
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setAssembledMediaUrl("");
    };
  }, [post.id, post.media_type, post.media_mime_type, post.media_parts]);

  useEffect(() => {
    const article = document.getElementById("story-" + post.id);
    if (!article) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6) onViewed(post.id);
    }, { threshold: [0.6] });
    observer.observe(article);
    return () => observer.disconnect();
  }, [onViewed, post.id]);

  // Warm only the next story's poster first. Attach the video source much closer
  // to the viewport, and let an explicit play action start the video request.
  useEffect(() => {
    if (post.media_type !== "video") return;
    const card = storyCardRef.current;
    if (!card) return;
    const posterObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setThumbnailNearViewport(true);
      if (post.thumbnail_url) {
        const posterImage = new Image();
        posterImage.decoding = "async";
        posterImage.src = post.thumbnail_url;
        if ("decode" in posterImage) void posterImage.decode().catch(() => undefined);
      }
      posterObserver.disconnect();
    }, { rootMargin: "1100px 0px", threshold: 0 });
    const sourceObserver = new IntersectionObserver(([entry]) => {
      setVideoNearViewport(entry.isIntersecting);
    }, { rootMargin: "220px 0px", threshold: 0 });
    const visibleObserver = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.12) {
        videoRef.current?.pause();
        setPlaying(false);
        setVideoBuffering(false);
        window.dispatchEvent(new CustomEvent("farhangnama:video-stop", { detail: post.id }));
      }
    }, { threshold: [0, 0.12] });
    posterObserver.observe(card);
    sourceObserver.observe(card);
    visibleObserver.observe(card);
    return () => {
      posterObserver.disconnect();
      sourceObserver.disconnect();
      visibleObserver.disconnect();
      videoRef.current?.pause();
      window.dispatchEvent(new CustomEvent("farhangnama:video-stop", { detail: post.id }));
    };
  }, [post.id, post.media_type, post.thumbnail_url]);

  // A single reveal per card; no scroll event handler or per-frame layout work.
  useEffect(() => {
    const card = storyCardRef.current;
    if (!card) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setCardRevealed(true);
        observer.disconnect();
      }
    }, { threshold: 0.08 });
    observer.observe(card);
    return () => observer.disconnect();
  }, [post.id]);

  // Only one story video may play at a time, even when cards overlap during scrolling.
  useEffect(() => {
    const stopOtherVideos = (event: Event) => {
      const activePostId = (event as CustomEvent<string>).detail;
      if (activePostId !== post.id) {
        videoRef.current?.pause();
        setPlaying(false);
      }
    };
    window.addEventListener("farhangnama:video-play", stopOtherVideos);
    return () => window.removeEventListener("farhangnama:video-play", stopOtherVideos);
  }, [post.id]);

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

  const deletePost = async () => {
    if (!isAdmin || !supabase || post.demo || deletingPost) return;
    const confirmed = window.confirm("این انتشار به‌همراه نظرها و پسندهای وابسته حذف شود؟ این کار بازگشت‌پذیر نیست.");
    if (!confirmed) return;

    setDeletingPost(true);
    setMediaMenuOpen(false);
    setMediaActionNotice("");
    try {
      // The database RLS policy independently verifies the admin role.
      const { error } = await supabase.from("posts").delete().eq("id", post.id);
      if (error) throw error;

      // Remove only media objects whose URLs belong to this post in the public media bucket.
      const mediaUrls = [
        post.media_url,
        post.thumbnail_url,
        ...(post.media_parts || []).map((part) => part.url),
      ].filter((url): url is string => Boolean(url));
      const storagePaths = Array.from(new Set(mediaUrls.flatMap((rawUrl) => {
        try {
          const pathname = new URL(rawUrl).pathname;
          const marker = "/object/public/media/";
          const signedMarker = "/object/sign/media/";
          const markerIndex = pathname.indexOf(marker);
          const signedIndex = pathname.indexOf(signedMarker);
          const index = markerIndex >= 0 ? markerIndex + marker.length : signedIndex >= 0 ? signedIndex + signedMarker.length : -1;
          if (index < 0) return [];
          const path = decodeURIComponent(pathname.slice(index)).replace(/^\/+|\/+$/g, "");
          return path ? [path] : [];
        } catch {
          return [];
        }
      })));

      if (storagePaths.length) {
        const { error: storageError } = await supabase.storage.from("media").remove(storagePaths);
        if (storageError) {
          console.error("Post deleted but media cleanup failed:", storageError);
          setMediaActionNotice("انتشار حذف شد؛ پاک‌سازی یک یا چند فایل رسانه‌ای کامل نشد.");
          window.setTimeout(() => setMediaActionNotice(""), 6000);
        }
      }
      onDeleted(post.id);
    } catch (error) {
      console.error("Post deletion failed:", error);
      setMediaActionNotice("حذف انتشار انجام نشد. دسترسی مدیر و اتصال را بررسی کن.");
      window.setTimeout(() => setMediaActionNotice(""), 5000);
    } finally {
      setDeletingPost(false);
    }
  };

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
      video.preload = "auto";
      setVideoBuffering(true);
      window.dispatchEvent(new CustomEvent("farhangnama:video-play", { detail: post.id }));
      try {
        await video.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
        setVideoBuffering(false);
        window.dispatchEvent(new CustomEvent("farhangnama:video-stop", { detail: post.id }));
      }
    } else {
      video.pause();
      setPlaying(false);
      window.dispatchEvent(new CustomEvent("farhangnama:video-stop", { detail: post.id }));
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
    try {
      if (post.media_type === "video" && mediaParts.length > 1) {
        const archive: Record<string, Uint8Array> = {};
        for (const part of mediaParts) {
          const response = await fetch(part.url);
          if (!response.ok) throw new Error("Download failed");
          archive[part.filename || (post.title + "-part-" + part.index + ".mp4")] = new Uint8Array(await response.arrayBuffer());
        }
        const { zipSync } = await import("fflate");
        const zipped = zipSync(archive, { level: 1 });
        const zipBytes = new Uint8Array(zipped.byteLength);
        zipBytes.set(zipped);
        const blobUrl = URL.createObjectURL(new Blob([zipBytes.buffer], { type: "application/zip" }));
        const anchor = document.createElement("a");
        anchor.href = blobUrl;
        anchor.download = (post.media_file_name || post.title || "farhangnama") + "-parts.zip";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
        setMediaActionNotice("همهٔ بخش‌های ویدیو در یک فایل ZIP آمادهٔ دریافت شدند.");
        window.setTimeout(() => setMediaActionNotice(""), 4500);
        return;
      }
      const blobs: Blob[] = [];
      for (const part of mediaParts) {
        const response = await fetch(part.url);
        if (!response.ok) throw new Error("Download failed");
        blobs.push(await response.blob());
      }
      const blob = new Blob(blobs, { type: post.media_mime_type || mediaParts[0]?.mime_type || "application/octet-stream" });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = post.media_file_name || (post.title.trim() || "farhangnama") + "." + blobExtension(blob.type);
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
    try {
      await navigator.clipboard.writeText(post.media_url);
      setMediaActionNotice("نشانی تصویر کپی شد.");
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
        <button type="button" role="menuitem" onClick={() => void downloadMedia()}><Download size={16} /> دانلود {post.media_type === "video" ? "ویدیو" : "تصویر"}</button>
        <button type="button" role="menuitem" onClick={() => void copyMediaLink()}><Copy size={16} /> کپی نشانی رسانه</button>
        <button type="button" role="menuitem" onClick={() => void toggleFullscreen()}><Maximize size={16} /> نمایش تمام‌صفحه</button>
        <button type="button" role="menuitem" className={saved ? "is-selected" : ""} onClick={() => { setMediaMenuOpen(false); onToggleSaved(post); }}><Bookmark size={16} fill={saved ? "currentColor" : "none"} /> {saved ? "برداشتن از ذخیره‌ها" : "ذخیره برای بعد"}</button>
        <button type="button" role="menuitem" className={disliked ? "is-selected" : ""} onClick={() => { setMediaMenuOpen(false); void toggleReaction("dislike"); }} disabled={post.demo || reactionPending}><ThumbsDown size={16} /> {disliked ? "برداشتن نپسند" : "نپسندیدن"}{dislikes > 0 && <small>{Intl.NumberFormat("fa-IR").format(dislikes)}</small>}</button>
        {isAdmin && !post.demo && <button type="button" role="menuitem" className="story-menu-delete" onClick={() => void deletePost()} disabled={deletingPost}><Trash2 size={16} /> {deletingPost ? "در حال حذف…" : "حذف این انتشار"}</button>}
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
      <article ref={storyCardRef} id={"story-" + post.id} className={"story-card story-scroll-reveal" + (cardRevealed ? " story-scroll-revealed" : "") + (post.demo ? " story-demo" : "") + (post.media_type === "image" ? " story-card-image" : "") + (portraitImageRatio ? " story-card-portrait" : "")} style={portraitCardWidth ? { width: portraitCardWidth } : undefined}>
        {post.media_type !== "video" && storyTopline}
        <div className={"story-media-wrap" + (post.media_type === "image" ? " story-image-wrap" : "")} style={portraitImageRatio ? { aspectRatio: portraitImageRatio } : undefined}>
          <div className="story-media-backdrop" />
          {post.media_type === "video" ? (
            <div className="story-video-segment-stage" key={activePartIndex}>
              <video
                ref={videoRef}
                className="story-media story-segment-slide"
                src={videoNearViewport ? activeMediaPart.url : undefined}
                poster={thumbnailNearViewport ? post.thumbnail_url || undefined : undefined}
                preload="none"
                playsInline
                muted={muted}
                onPlay={() => { setPlaying(true); setVideoBuffering(false); }}
                onPlaying={() => setVideoBuffering(false)}
                onWaiting={() => setVideoBuffering(true)}
                onPause={() => setPlaying(false)}
                onError={() => { setVideoBuffering(false); setMediaPartsError("پخش این بخش از ویدیو ناموفق بود؛ اتصال یا قالب فایل را بررسی کن."); }}
                onEnded={() => {
                  if (activePartIndex < mediaParts.length - 1) {
                    autoplayNextPartRef.current = true;
                    setActivePartIndex((current) => current + 1);
                  } else {
                    setPlaying(false);
                    window.dispatchEvent(new CustomEvent("farhangnama:video-stop", { detail: post.id }));
                  }
                }}
                onCanPlay={(event) => {
                  setVideoBuffering(false);
                  if (!autoplayNextPartRef.current) return;
                  autoplayNextPartRef.current = false;
                  void event.currentTarget.play().then(() => setPlaying(true)).catch(() => {
                    setPlaying(false);
                    window.dispatchEvent(new CustomEvent("farhangnama:video-stop", { detail: post.id }));
                  });
                }}
                onLoadedMetadata={(event) => { setVideoDuration(event.currentTarget.duration); setVideoTime(0); setVideoBuffering(false); }}
                onTimeUpdate={(event) => setVideoTime(event.currentTarget.currentTime)}
              />
            </div>
          ) : post.media_type === "image" ? (
            mediaPartsLoading ? <div className="story-image-loading"><OrbitalLoader variant="media" label="در حال آماده‌سازی تصویر کامل…" /></div> : !brokenImage && !mediaPartsError ? (
              <>
                <img className={"story-media" + (imageLoading ? " story-media-pending" : "")} src={assembledMediaUrl || post.media_url} alt={post.title} loading="lazy" decoding="async" fetchPriority="low" onLoad={(event) => {
                  const { naturalWidth, naturalHeight } = event.currentTarget;
                  setPortraitImageRatio(naturalHeight > naturalWidth ? naturalWidth / naturalHeight : null);
                  setImageLoading(false);
                }} onError={() => { setImageLoading(false); setBrokenImage(true); }} />
                {imageLoading && <div className="story-image-loading"><OrbitalLoader variant="media" label="در حال دریافت تصویر از سرور…" /></div>}
              </>
            ) : <div className="story-art-fallback"><span className="fallback-sun" /><span className="fallback-line" /><span className="fallback-caption">{mediaPartsError || "پیش‌نمایش تصویر در دسترس نیست"}</span></div>
          ) : post.media_type === "audio" ? (
            <div className="story-file-card story-audio-card">
              <span className="story-file-icon"><Volume2 size={32} /></span>
              <strong>{post.media_file_name || post.title}</strong>
              <small>فایل صوتی · {mediaParts.length > 1 ? formatNumber(mediaParts.length) + " بخش" : "پخش مستقیم"}</small>
              {mediaPartsLoading ? <span>در حال آماده‌سازی صدا…</span> : assembledMediaUrl || mediaParts.length === 1 ? <audio controls preload="metadata" src={assembledMediaUrl || post.media_url} /> : <span>{mediaPartsError}</span>}
            </div>
          ) : (
            <div className="story-file-card">
              <span className="story-file-icon"><Download size={32} /></span>
              <strong>{post.media_file_name || post.title}</strong>
              <small>{post.media_mime_type || "فایل پیوست"} · {formatNumber(mediaParts.length)} بخش</small>
              <button type="button" onClick={() => void downloadMedia()} disabled={mediaPartsLoading}><Download size={16} /> دریافت فایل کامل</button>
              {mediaPartsLoading && <span>در حال آماده‌سازی فایل…</span>}
              {mediaPartsError && <span>{mediaPartsError}</span>}
            </div>
          )}

          {post.media_type === "video" && storyTopline}
          {hasMultipleVideoParts && <div className="story-segment-indicator" dir="ltr">
            <div className="story-segment-bars">{mediaParts.map((part, index) => <button key={part.url} type="button" aria-label={"رفتن به بخش " + (index + 1)} className={index === activePartIndex ? "is-active" : index < activePartIndex ? "is-done" : ""} onClick={() => { autoplayNextPartRef.current = false; setActivePartIndex(index); setPlaying(false); }} />)}</div>
            <span>بخش {formatNumber(activePartIndex + 1)} از {formatNumber(mediaParts.length)} · هر بخش حداکثر ۱۴۵ مگابایت</span>
            <div className="story-segment-arrows"><button type="button" disabled={activePartIndex === 0} onClick={() => { setActivePartIndex((v) => Math.max(0, v - 1)); setPlaying(false); }} aria-label="بخش قبلی"><ArrowRight size={14}/></button><button type="button" disabled={activePartIndex === mediaParts.length - 1} onClick={() => { setActivePartIndex((v) => Math.min(mediaParts.length - 1, v + 1)); setPlaying(false); }} aria-label="بخش بعدی"><ArrowLeft size={14}/></button></div>
          </div>}


          {post.demo && post.media_type === "video" && <span className="preview-badge">پیش‌نمایشِ نمونه</span>}

          {post.media_type === "video" && videoBuffering && <div className="story-video-buffering" role="status"><OrbitalLoader variant="media" label="در حال آماده‌سازی پخش…" /></div>}
          {post.media_type === "video" && mediaPartsError && <span className="story-video-error" role="status">{mediaPartsError}</span>}
          {post.media_type === "video" && (
            <button className={"video-center-play" + (playing ? " is-playing" : "") + (videoBuffering ? " is-buffering" : "")} type="button" onClick={() => void toggleVideo()} aria-label={playing ? "ویدیو در حال پخش است" : videoBuffering ? "در حال آماده‌سازی ویدیو" : "پخش ویدیو"} aria-hidden={playing} tabIndex={playing ? -1 : 0} disabled={playing || videoBuffering}>
              {videoBuffering ? <span className="video-play-spinner" aria-hidden="true" /> : <Play size={24} fill="currentColor" />}
            </button>
          )}

          {post.media_type === "video" && storyInteractions}

          {post.media_type === "video" && <div className="story-gradient" />}
          {mediaActionNotice && post.media_type === "video" && <span className="story-media-notice" role="status">{mediaActionNotice}</span>}
          {post.media_type === "video" && storyCaption(true)}
          {post.media_type === "video" && <span className="story-index">{String(post.demo ? "۰" + (post.id === "sample-one" ? "۱" : post.id === "sample-two" ? "۲" : "۳") : "۰۱")}</span>}
        </div>
        {post.media_type !== "video" && storyCaption(false)}
        {post.media_type !== "video" && storyInteractions}
        {mediaActionNotice && post.media_type !== "video" && <span className="story-media-notice story-image-notice" role="status">{mediaActionNotice}</span>}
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
