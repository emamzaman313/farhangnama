"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Gauge, MonitorCog, Play, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import styles from "./page.module.css";

type Quality = "low" | "medium" | "high" | "ultra";
type Machine = {
  renderer: string; cores: number; memoryGB: number | null; tier: number;
  gpuLabel: string; recommendation: Quality; reasons: string[]; viewport: string;
};
const ORDER: Quality[] = ["low", "medium", "high", "ultra"];
const LABEL: Record<Quality, string> = { low: "سبک", medium: "متعادل", high: "بالا", ultra: "فوق‌سنگین" };
const DESCRIPTION: Record<Quality, string> = {
  low: "برای سیستم‌های ضعیف، گرافیک یکپارچه و اولویت روان بودن",
  medium: "تعادل مناسب بین کیفیت تصویر و روانی در بیشتر رایانه‌های معمولی",
  high: "برای کارت گرافیک مجزا و پردازندهٔ نسبتاً قوی",
  ultra: "بسیار سنگین؛ فقط برای سیستم‌های رده‌بالا و با احتمال لگ بیشتر",
};

function detectMachine(): Machine {
  const nav = navigator as Navigator & { deviceMemory?: number };
  let renderer = "";
  let maxTextureSize = 0;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || "");
      maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch { renderer = ""; }

  const cores = Number(nav.hardwareConcurrency || 0);
  const memoryGB = Number.isFinite(nav.deviceMemory) ? Number(nav.deviceMemory) : null;
  const gpu = renderer.toLowerCase();
  let tier = 1;
  let gpuLabel = renderer || "مدل گرافیک توسط مرورگر مخفی شده";

  if (/swiftshader|llvmpipe|softpipe|basic render|software raster/.test(gpu)) {
    tier = 0; gpuLabel = "رندر نرم‌افزاری";
  } else if (/rtx\s*[2-9]\d{3}|geforce rtx|radeon rx (6[6-9]\d{2}|7\d{3})|arc a7|apple m\d+ (pro|max|ultra)/.test(gpu)) {
    tier = 3;
  } else if (/iris xe|xe graphics|gtx\s*(9|10|16)\d\d|geforce mx|radeon.*(vega|rx [4-6]\d{2}|graphics)|apple m\d|arc a3|adreno [67]\d\d/.test(gpu)) {
    tier = 2;
  } else if (/intel.*(hd|uhd) graphics|iris plus|mali|powervr|adreno/.test(gpu)) {
    tier = 1;
  } else {
    tier = cores >= 8 ? 2 : 1;
    gpuLabel = renderer ? renderer + " (تشخیص تقریبی)" : "گرافیک ناشناس؛ تشخیص محافظه‌کارانه";
  }

  let index = tier >= 3 ? 2 : tier === 2 ? 1 : 0;
  const reasons: string[] = [];
  reasons.push("توان گرافیک: " + (tier === 3 ? "قوی" : tier === 2 ? "متوسط" : "پایه یا نامشخص"));
  if (cores > 0) {
    if (cores <= 4) { index = Math.min(index, 0); reasons.push("پردازنده با " + cores + " رشتهٔ قابل‌استفاده: پیشنهاد سبک"); }
    else if (cores <= 6) { index = Math.min(index, 1); reasons.push("پردازنده با " + cores + " رشتهٔ قابل‌استفاده: سقف متعادل"); }
    else reasons.push("پردازنده: " + cores + " رشتهٔ قابل‌استفاده");
  }
  if (memoryGB !== null) {
    if (memoryGB <= 2) { index = 0; reasons.push("حافظهٔ قابل‌گزارش مرورگر: حداکثر " + memoryGB + " گیگابایت"); }
    else if (memoryGB <= 4) { index = Math.min(index, 1); reasons.push("حافظهٔ قابل‌گزارش مرورگر: " + memoryGB + " گیگابایت"); }
  }
  if (maxTextureSize > 0 && maxTextureSize < 8192) {
    index = Math.min(index, 1); reasons.push("محدودیت بافت گرافیکی");
  }
  const pixels = window.innerWidth * window.innerHeight * Math.pow(Math.min(window.devicePixelRatio || 1, index >= 2 ? 1.5 : 1), 2);
  if (tier <= 2 && pixels > 4500000) {
    index = Math.max(0, index - 1); reasons.push("نمایشگر پُروضوح؛ فشار بیشتر روی پردازش تصویر");
  }
  const recommendation = ORDER[Math.min(index, 2)];
  return {
    renderer: renderer || "اطلاعات دقیق GPU در دسترس نیست", cores, memoryGB, tier,
    gpuLabel, recommendation, reasons, viewport: window.innerWidth + "×" + window.innerHeight,
  };
}

export default function CityLauncher() {
  const [machine, setMachine] = useState<Machine | null>(null);
  const [quality, setQuality] = useState<Quality>("medium");
  const [started, setStarted] = useState(false);
  const [autoGuard, setAutoGuard] = useState(false);

  useEffect(() => {
    const result = detectMachine();
    setMachine(result);
    try {
      const saved = localStorage.getItem("cultureNama.cityQuality") as Quality | null;
      setQuality(saved && ORDER.includes(saved) ? saved : result.recommendation);
    } catch { setQuality(result.recommendation); }
  }, []);

  const gameUrl = useMemo(
    () => "/iran-farda-city/index.html?demo=0&menu=0&cam=city&quality=" + quality + "&perfguard=" + (autoGuard ? "1" : "0"),
    [quality, autoGuard],
  );

  function start() {
    try { localStorage.setItem("cultureNama.cityQuality", quality); } catch { /* private mode */ }
    setStarted(true);
  }

  if (started) {
    return (
      <section className={styles.gameFrame} aria-label="بازی اصلی Fable Cities">
        <div className={styles.frameTop}>
          <div>
            <strong>Fable Cities · کیفیت {LABEL[quality]}</strong>
            <span>{autoGuard ? "محافظ خودکار روشن است و ممکن است کیفیت را کاهش دهد." : "محافظ خودکار خاموش است؛ کیفیت انتخابی تو ثابت می‌ماند."}</span>
          </div>
          <button type="button" className={styles.changeQuality} onClick={() => setStarted(false)}>
            <RotateCcw size={15}/> تغییر کیفیت
          </button>
          <a href={gameUrl} target="_blank" rel="noreferrer">اجرای تمام‌صفحه</a>
        </div>
        <iframe className={styles.game} src={gameUrl} title="Fable Cities — بازی اصلی شهرسازی سه‌بعدی" loading="eager" allow="fullscreen; autoplay" />
      </section>
    );
  }

  return (
    <section className={styles.setup} aria-label="تنظیم کیفیت گرافیکی">
      <div className={styles.setupHeading}>
        <span className={styles.setupIcon}><MonitorCog size={23}/></span>
        <div>
          <div className={styles.kicker}><Sparkles size={15}/> تنظیم اولیهٔ اجرا</div>
          <h2>قدرت سیستم را بسنجیم؛ بعد شهر را بسازیم</h2>
          <p>کیفیت را پیش از بارگذاری جهان انتخاب کن. پیشنهاد زیر با اطلاعاتی که مرورگر از رایانه‌ات می‌دهد ساخته شده است.</p>
        </div>
      </div>

      {machine ? (
        <div className={styles.machineInfo}>
          <div><span>پردازنده</span><strong>{machine.cores ? machine.cores + " رشتهٔ پردازشی" : "نامشخص"}</strong></div>
          <div><span>حافظهٔ قابل‌گزارش</span><strong>{machine.memoryGB === null ? "نامشخص" : machine.memoryGB + " GB"}</strong></div>
          <div className={styles.gpuInfo}><span>گرافیک شناسایی‌شده</span><strong title={machine.renderer}>{machine.gpuLabel}</strong></div>
        </div>
      ) : <div className={styles.detecting}>در حال بررسی توان گرافیکی و پردازنده…</div>}

      {machine && (
        <div className={styles.recommendation}>
          <div className={styles.recommendTop}>
            <span><ShieldCheck size={17}/> پیشنهاد برای این رایانه</span>
            <strong>{LABEL[machine.recommendation]}</strong>
          </div>
          <p>{DESCRIPTION[machine.recommendation]}</p>
          <ul>{machine.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          <small>این تخمین سخت‌افزاری است، نه آزمون قطعی FPS؛ درایور، دما و برنامه‌های باز هم روی نتیجه اثر دارند.</small>
        </div>
      )}

      <div className={styles.qualityTitle}><Gauge size={17}/> سطح گرافیک را انتخاب کن</div>
      <div className={styles.qualityGrid}>
        {ORDER.map((item) => (
          <button key={item} type="button"
            className={quality === item ? styles.qualitySelected : styles.qualityOption}
            onClick={() => setQuality(item)} aria-pressed={quality === item}>
            <strong>{LABEL[item]}</strong>
            <span>{DESCRIPTION[item]}</span>
            {machine?.recommendation === item && <em>پیشنهاد سیستم</em>}
          </button>
        ))}
      </div>

      <label className={styles.guardToggle}>
        <input type="checkbox" checked={autoGuard} onChange={(event) => setAutoGuard(event.target.checked)} />
        اجازه بده در صورت افت فریم، بازی خودش کیفیت گرافیک را پایین بیاورد
      </label>

      <div className={styles.setupActions}>
        <button type="button" className={styles.launchButton} data-testid="launch-city" onClick={start} disabled={!machine}>
          <Play size={18} fill="currentColor"/> اجرای بازی با کیفیت {LABEL[quality]}
        </button>
        <button type="button" className={styles.autoButton} onClick={() => machine && setQuality(machine.recommendation)} disabled={!machine}>
          <ArrowRight size={16}/> انتخاب پیشنهاد سیستم
        </button>
      </div>
      <p className={styles.setupNote}>برای شروع روان، پیشنهاد سیستم را انتخاب کن. «فوق‌سنگین» می‌تواند حتی روی بعضی رایانه‌های قوی هم لگ ایجاد کند. انتخابت برای ورود بعدی ذخیره می‌شود.</p>
    </section>
  );
}
