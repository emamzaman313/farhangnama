"use client";

import { Minus, Pause, Play, Plus, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { supabase } from "@/lib/supabase";

type MusicSettings = { music_url: string; music_title: string; music_enabled: boolean };

const emptySettings: MusicSettings = { music_url: "", music_title: "", music_enabled: false };

function clock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "۰:۰۰";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60).toString().padStart(2, "0");
  return (minutes ? String(minutes) : "۰") + ":" + rest;
}

export function MusicDock() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const touchStartY = useRef<number | null>(null);
  const attemptedPlay = useRef(false);
  const interruptedByVideo = useRef(false);
  const activeVideoPostId = useRef<string | null>(null);
  const [settings, setSettings] = useState<MusicSettings>(emptySettings);
  const [expanded, setExpanded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playBlocked, setPlayBlocked] = useState(false);

  useEffect(() => {
    const pauseForStoryVideo = (event: Event) => {
      activeVideoPostId.current = (event as CustomEvent<string>).detail || null;
      const audio = audioRef.current;
      if (!audio || audio.paused) return;
      interruptedByVideo.current = true;
      audio.pause();
    };
    const resumeAfterStoryVideo = (event: Event) => {
      const stoppedPostId = (event as CustomEvent<string>).detail;
      if (!stoppedPostId || activeVideoPostId.current !== stoppedPostId) return;
      activeVideoPostId.current = null;
      if (!interruptedByVideo.current) return;
      interruptedByVideo.current = false;
      const audio = audioRef.current;
      if (!audio || !settings.music_url || !settings.music_enabled) return;
      void audio.play().catch(() => setPlayBlocked(true));
    };
    window.addEventListener("farhangnama:video-play", pauseForStoryVideo);
    window.addEventListener("farhangnama:video-stop", resumeAfterStoryVideo);
    return () => {
      window.removeEventListener("farhangnama:video-play", pauseForStoryVideo);
      window.removeEventListener("farhangnama:video-stop", resumeAfterStoryVideo);
    };
  }, [settings.music_enabled, settings.music_url]);

  useEffect(() => {
    const openPlayer = () => setExpanded(true);
    window.addEventListener("farhangnama:open-music", openPlayer);
    return () => window.removeEventListener("farhangnama:open-music", openPlayer);
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("farhangnama:music-availability", { detail: Boolean(settings.music_url && settings.music_enabled) }));
  }, [settings.music_enabled, settings.music_url]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    void client
      .from("site_settings")
      .select("music_url, music_title, music_enabled")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setSettings(data as MusicSettings);
      });
    const channel = client
      .channel("global-music-settings")
      .on("postgres_changes", { event: "*", schema: "public", table: "site_settings" }, (event) => {
        if (event.new && "music_url" in event.new) setSettings(event.new as MusicSettings);
      })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    attemptedPlay.current = false;
    if (!audio || !settings.music_url || !settings.music_enabled || attemptedPlay.current) return;
    attemptedPlay.current = true;
    void audio.play().then(() => {
      setPlaying(true);
      setPlayBlocked(false);
    }).catch(() => setPlayBlocked(true));
  }, [settings.music_url, settings.music_enabled]);

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio || !settings.music_url) {
      setExpanded(true);
      return;
    }
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
        setPlayBlocked(false);
      } catch {
        setPlayBlocked(true);
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const seek = (amount: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + amount));
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartY.current = event.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartY.current;
    const end = event.changedTouches[0]?.clientY;
    if (start === null || end === undefined) return;
    if (start - end > 28) setExpanded(true);
    if (end - start > 28) setExpanded(false);
    touchStartY.current = null;
  };

  if (!settings.music_url || !settings.music_enabled) return null;

  return (
    <div
      className={"music-dock" + (expanded ? " expanded" : " collapsed") + (playing ? " is-playing" : "")}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <audio
        ref={audioRef}
        src={settings.music_url || undefined}
        preload="metadata"
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      {expanded ? (
        <div className="music-panel">
          <div className="music-drag-handle" />
          <div className="music-visualizer" aria-hidden="true">
            <span /><span /><span /><span /><span />
          </div>
          <div className="music-main-copy">
            <span className="eyebrow">{settings.music_url ? "موسیقیِ منتخبِ مدیر" : "رادیوی فرهنگ‌نما"}</span>
            <strong>{settings.music_title || (settings.music_url ? "موسیقی گروه" : "هنوز آهنگی انتخاب نشده")}</strong>
            <small>{playBlocked ? "برای شروع پخش، دکمهٔ اجرا را لمس کن" : "همراهِ روایت‌های این محله"}</small>
          </div>
          <div className="music-controls">
            <button className="icon-button subtle" type="button" onClick={() => seek(-10)} aria-label="۱۰ ثانیه عقب">
              <SkipBack size={17} /><span className="skip-number">۱۰</span>
            </button>
            <button className="play-button" type="button" onClick={() => void toggle()} aria-label={playing ? "مکث" : "پخش"}>
              {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
            </button>
            <button className="icon-button subtle" type="button" onClick={() => seek(10)} aria-label="۱۰ ثانیه جلو">
              <SkipForward size={17} /><span className="skip-number">۱۰</span>
            </button>
          </div>
          <div className="music-timeline">
            <span>{clock(current)}</span>
            <input
              aria-label="جایگاه پخش"
              type="range"
              min="0"
              max={duration || 0}
              value={Math.min(current, duration || 0)}
              onChange={(event) => {
                const value = Number(event.currentTarget.value);
                if (audioRef.current) audioRef.current.currentTime = value;
              }}
            />
            <span>{clock(duration)}</span>
          </div>
          <div className="music-bottom-row">
            <span className="music-status"><span className={playing ? "pulse-dot" : "status-dot"} /> پخش برای همهٔ همراهان</span>
            <button className="icon-button subtle" type="button" onClick={() => {
              if (audioRef.current) audioRef.current.muted = !muted;
              setMuted((value) => !value);
            }} aria-label={muted ? "فعال کردن صدا" : "بی‌صدا کردن"}>
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <button className="icon-button subtle" type="button" aria-label="بستن پخش‌کننده" onClick={() => setExpanded(false)}>
              <Minus size={17} />
            </button>
          </div>
        </div>
      ) : (
        <button className="music-collapsed" type="button" onClick={() => setExpanded(true)} aria-label="باز کردن پخش‌کنندهٔ موسیقی">
          <span className={"music-disc" + (playing ? " spinning" : "")}><Volume2 size={18} /></span>
          <span className="music-collapsed-copy">
            <small>موسیقی منتخب مدیر</small>
            <strong>{settings.music_title || "صدای محله"}</strong>
          </span>
          <span className="music-collapse-play" onClick={(event) => { event.stopPropagation(); void toggle(); }}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </span>
          <span className="music-expand-arrow"><Plus size={14} /></span>
        </button>
      )}
    </div>
  );
}
