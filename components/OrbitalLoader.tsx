"use client";

import { useEffect, useId, useRef, useState } from "react";
import "./OrbitalLoader.css";

type LoaderVariant = "startup" | "media";

function OrbitalMark({ variant }: { variant: LoaderVariant }) {
  const uid = useId().replace(/:/g, "");
  const coreId = uid + "-" + variant + "-core";
  const ringId = uid + "-" + variant + "-ring";
  const glowId = uid + "-" + variant + "-glow";
  return (
    <svg className="orbital-mark" viewBox="0 0 220 220" role="img" aria-label="نشان متحرک فرهنگ‌نما">
      <defs>
        <radialGradient id={coreId} cx="38%" cy="30%" r="70%">
          <stop offset="0" stopColor={variant === "startup" ? "#b9fff0" : "#f4fff9"} />
          <stop offset=".28" stopColor={variant === "startup" ? "#247d78" : "#8bcfc1"} />
          <stop offset=".72" stopColor="#102d2b" />
          <stop offset="1" stopColor="#061514" />
        </radialGradient>
        <linearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={variant === "startup" ? "#6ffff0" : "#2b9f91"} />
          <stop offset=".52" stopColor={variant === "startup" ? "#e4c477" : "#d3b16c"} />
          <stop offset="1" stopColor={variant === "startup" ? "#42c5e8" : "#70bcb0"} />
        </linearGradient>
        <filter id={glowId} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g className="orbital-orbit orbital-orbit-a" fill="none" stroke={`url(#${ringId})`}>
        <circle cx="110" cy="110" r="87" strokeWidth="2.2" opacity=".92" />
        <ellipse cx="110" cy="110" rx="98" ry="43" strokeWidth="1.15" opacity=".58" />
        <path d="M22 110H198M110 22V198" strokeWidth=".8" opacity=".35" />
      </g>
      <g className="orbital-orbit orbital-orbit-b" fill="none" stroke={variant === "startup" ? "#d8f8ef" : "#9bcfc2"}>
        <ellipse cx="110" cy="110" rx="72" ry="101" strokeWidth="1.3" opacity=".56" />
        <circle cx="110" cy="110" r="64" strokeWidth="1" strokeDasharray="2 7" opacity=".62" />
      </g>
      <g className="orbital-sunrays" filter={`url(#${glowId})`}>
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x="106" y="24" width="8" height="22" rx="4" fill={i % 3 === 0 ? "#f0ca78" : variant === "startup" ? "#69e9e1" : "#58b8a9"} transform={`rotate(${i * 30} 110 110)`} opacity=".94" />)}
      </g>
      <g className="orbital-satellites" fill={variant === "startup" ? "#f1d18a" : "#b58b4e"}>
        <circle cx="110" cy="10" r="4.5" /><circle cx="202" cy="110" r="3.5" /><circle cx="110" cy="210" r="4" /><circle cx="18" cy="110" r="3.5" />
      </g>
      <circle cx="110" cy="110" r="43" fill={`url(#${coreId})`} stroke={variant === "startup" ? "#8ff9ed" : "#7dc9bc"} strokeWidth="2" />
      <circle cx="110" cy="110" r="35" fill="none" stroke="#e8d08f" strokeWidth=".8" opacity=".62" />
      <path d="M83 96c9-17 31-23 49-13" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".36" />
      <path d="M83 124c13 13 40 14 54-1" fill="none" stroke={variant === "startup" ? "#7af5e9" : "#c2eee1"} strokeWidth="1.5" opacity=".52" />
    </svg>
  );
}

export function OrbitalLoader({ variant = "media", label }: { variant?: LoaderVariant; label?: string }) {
  return (
    <div className={`orbital-loader orbital-loader-${variant}`} aria-live="polite">
      <OrbitalMark variant={variant} />
      {label && <span className="orbital-loader-label">{label}</span>}
    </div>
  );
}

export function StartupSplash({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(true);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    if (!ready) return;
    const delay = Math.max(0, 1450 - (Date.now() - startedAt.current));
    const timer = window.setTimeout(() => setVisible(false), delay);
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    const failsafe = window.setTimeout(() => setVisible(false), 6500);
    return () => window.clearTimeout(failsafe);
  }, []);

  if (!visible) return null;
  return (
    <div className="farhangnama-startup-splash" role="status" aria-label="فرهنگ‌نما در حال راه‌اندازی است">
      <div className="startup-splash-grid" aria-hidden="true" />
      <div className="startup-splash-content">
        <OrbitalLoader variant="startup" />
        <span className="startup-splash-brand">فرهنگ‌نما</span>
        <strong>روایتِ کارهای خوب</strong>
        <div className="startup-splash-track"><span /></div>
        <small>در حال آماده‌سازی تجربهٔ شما</small>
      </div>
      <span className="startup-splash-version">CULTURENAMA · EXPERIENCE LOADING</span>
    </div>
  );
}
