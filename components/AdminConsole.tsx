"use client";

import {
  ArrowLeft,
  AudioLines,
  Activity,
  BadgeCheck,
  Banknote,
  Check,
  ChevronLeft,
  CircleAlert,
  Clock3,
  FileImage,
  Film,
  HeartHandshake,
  Home,
  ImagePlus,
  LoaderCircle,
  Menu,
  MessageCircle,
  Music2,
  Save,
  Send,
  Settings2,
  Shield,
  Trash2,
  Upload,
  UsersRound,
  Video,
  X,
} from "lucide-react";
import Link from "next/link";
import { QRCodeCanvas } from "qrcode.react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useSession } from "@/components/Providers";
import {
  analyzeImageWatermark,
  getAdaptiveWatermarkColors,
  imageWatermarkPositions,
  recommendImageWatermark,
  type ImageWatermarkPosition,
  type ImageWatermarkSettings,
  type ImageWatermarkStyle,
  type ImageWatermarkAnalysis,
} from "@/lib/image-watermark";
import { createMediaUploadTarget, uploadMediaFile, type MediaUploadTarget } from "@/lib/upload";
import { supabase } from "@/lib/supabase";
import type { SiteSettings, SupportRequest, CulturalPost } from "@/lib/types";
import { BANK_CARD_OPTIONS, getBankCardTheme, getBankCardAsset } from "@/lib/bank-card-design";
import { BrandMark } from "@/components/BrandMark";
import { AdminActivityCenter } from "@/components/AdminActivityCenter";
import { AdminBatchUploader } from "@/components/AdminBatchUploader";
import { getStoryMediaKind } from "@/lib/story-media";

type AdminTab = "overview" | "publish" | "comments" | "support" | "settings" | "organization";
type CommentRow = {
  id: string;
  post_id: string;
  content: string;
  visible: boolean;
  created_at: string;
  profiles?: { display_name: string } | null;
  posts?: { title: string } | null;
};

const blankSettings: SiteSettings = {
  bank_name: "",
  card_holder: "",
  card_number: "",
  iban: "",
  donation_message: "",
  music_url: "",
  music_title: "",
  music_enabled: false,
};

const amountFormat = new Intl.NumberFormat("fa-IR");

function detailLevelLabel(detail: number) {
  return detail < 22 ? "کم" : detail < 42 ? "متوسط" : "زیاد";
}

export function AdminConsole() {
  const { user, profile, role, loading } = useSession();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [posts, setPosts] = useState<CulturalPost[]>([]);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [receiptUrls, setReceiptUrls] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<SiteSettings>(blankSettings);
  const [stats, setStats] = useState({ posts: 0, comments: 0, supports: 0 });
  const [pendingCount, setPendingCount] = useState(0);
  const [loadingData, setLoadingData] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("گزارش تصویری");
  const [published, setPublished] = useState(true);
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [watermarkStyle, setWatermarkStyle] = useState<ImageWatermarkStyle>("soft-background");
  const [watermarkPosition, setWatermarkPosition] = useState<ImageWatermarkPosition>("center");
  const [watermarkSizePercent, setWatermarkSizePercent] = useState(36);
  const [watermarkQrOpacity, setWatermarkQrOpacity] = useState(100);
  const [watermarkTextOpacity, setWatermarkTextOpacity] = useState(20);
  const [watermarkBackgroundOpacity, setWatermarkBackgroundOpacity] = useState(90);
  const [watermarkAutoContrast, setWatermarkAutoContrast] = useState(true);
  const [manualQrColor, setManualQrColor] = useState("#111713");
  const [manualBackgroundColor, setManualBackgroundColor] = useState("#fffdf6");
  const [manualTextColor, setManualTextColor] = useState("#fffdf6");
  const [manualTextOutlineColor, setManualTextOutlineColor] = useState("#17231d");
  const [watermarkAnalysis, setWatermarkAnalysis] = useState<ImageWatermarkAnalysis | null>(null);
  const [watermarkAnalyzing, setWatermarkAnalyzing] = useState(false);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaUploadTarget, setMediaUploadTarget] = useState<MediaUploadTarget | null>(null);
  const qrCodeRef = useRef<HTMLCanvasElement>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicProgress, setMusicProgress] = useState(0);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingMusic, setSavingMusic] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavOpen]);

  const loadData = useCallback(async () => {
    const client = supabase;
    if (!client || role !== "admin") return;
    setLoadingData(true);
    const [postResult, commentResult, supportResult, settingResult, postCount, commentCount, supportCount, pendingResult] =
      await Promise.all([
        client.from("posts").select("*").order("created_at", { ascending: false }).limit(100),
        client.from("comments").select("id, post_id, content, visible, created_at, profiles(display_name), posts(title)").order("created_at", { ascending: false }).limit(100),
        client.from("support_requests").select("id, amount_toman, donor_name, message, transfer_reference, payment_status, created_at, items_snapshot, campaign_id, receipt_path, receipt_uploaded_at, profiles(display_name)").order("created_at", { ascending: false }).limit(100),
        client.from("site_settings").select("bank_name, card_holder, card_number, iban, donation_message, music_url, music_title, music_enabled").eq("id", 1).maybeSingle(),
        client.from("posts").select("*", { count: "exact", head: true }),
        client.from("comments").select("*", { count: "exact", head: true }),
        client.from("support_requests").select("*", { count: "exact", head: true }),
        client.from("comments").select("*", { count: "exact", head: true }).eq("visible", false),
      ]);
    if (postResult.data) setPosts(postResult.data as CulturalPost[]);
    if (commentResult.data) setComments(commentResult.data as unknown as CommentRow[]);
    if (supportResult.data) {
      const rows = supportResult.data as unknown as SupportRequest[];
      setSupportRequests(rows);
      const signed = await Promise.all(rows.filter((row) => row.receipt_path).map(async (row) => {
        const { data } = await client.storage.from("payment-receipts").createSignedUrl(row.receipt_path as string, 3600);
        return [row.id, data?.signedUrl || ""] as const;
      }));
      setReceiptUrls(Object.fromEntries(signed));
    }
    if (settingResult.data) setSettings(settingResult.data as SiteSettings);
    setStats({ posts: postCount.count || 0, comments: commentCount.count || 0, supports: supportCount.count || 0 });
    setPendingCount(pendingResult.count || 0);
    setLoadingData(false);
  }, [role]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!mediaFile) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(mediaFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaFile]);

  useEffect(() => {
    let cancelled = false;
    setWatermarkAnalysis(null);
    if (!mediaFile?.type.startsWith("image/")) {
      setWatermarkAnalyzing(false);
      return;
    }
    setWatermarkAnalyzing(true);
    void analyzeImageWatermark(mediaFile).then((analysis) => {
      if (cancelled) return;
      setWatermarkAnalysis(analysis);
      const recommendation = recommendImageWatermark(analysis, "soft-background");
      setWatermarkPosition(recommendation.position);
      setWatermarkSizePercent(recommendation.sizePercent);
      setWatermarkQrOpacity(recommendation.qrOpacity);
      setWatermarkTextOpacity(recommendation.textOpacity);
      setWatermarkBackgroundOpacity(recommendation.backgroundOpacity);
    }).catch(() => {
      if (!cancelled) setWatermarkAnalysis(null);
    }).finally(() => {
      if (!cancelled) setWatermarkAnalyzing(false);
    });
    return () => { cancelled = true; };
  }, [mediaFile]);

  const watermarkRecommendation = watermarkAnalysis ? recommendImageWatermark(watermarkAnalysis, watermarkStyle) : null;
  const selectedWatermarkRegion = watermarkAnalysis?.regions.find((region) => region.position === watermarkPosition) || null;
  const recommendedWatermarkPosition = watermarkRecommendation
    ? imageWatermarkPositions.find((position) => position.value === watermarkRecommendation.position)?.label
    : "";
  const adaptiveWatermarkColors = getAdaptiveWatermarkColors(watermarkAnalysis, watermarkPosition, watermarkStyle);
  const imageWatermarkSettings: ImageWatermarkSettings = {
    style: watermarkStyle,
    position: watermarkPosition,
    sizePercent: watermarkSizePercent,
    qrOpacity: watermarkQrOpacity,
    textOpacity: watermarkTextOpacity,
    backgroundOpacity: watermarkBackgroundOpacity,
    qrColor: watermarkAutoContrast ? adaptiveWatermarkColors.qrColor : manualQrColor,
    backgroundColor: watermarkAutoContrast ? adaptiveWatermarkColors.backgroundColor : manualBackgroundColor,
    textColor: watermarkAutoContrast ? adaptiveWatermarkColors.textColor : manualTextColor,
    textOutlineColor: watermarkAutoContrast ? adaptiveWatermarkColors.textOutlineColor : manualTextOutlineColor,
  };

  const applyWatermarkRecommendation = () => {
    if (!watermarkAnalysis || !watermarkRecommendation) return;
    setWatermarkPosition(watermarkRecommendation.position);
    setWatermarkSizePercent(watermarkRecommendation.sizePercent);
    setWatermarkQrOpacity(watermarkRecommendation.qrOpacity);
    setWatermarkTextOpacity(watermarkRecommendation.textOpacity);
    setWatermarkBackgroundOpacity(watermarkRecommendation.backgroundOpacity);
  };

  const updateSetting = (key: keyof SiteSettings, value: string | boolean) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const publishPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!supabase || !user || !mediaFile) {
      setError("یک عکس یا ویدیو انتخاب کن.");
      return;
    }
    if (mediaFile.size > 150 * 1024 * 1024) {
      setError("حجم فایل نباید از ۱۵۰ مگابایت بیشتر باشد.");
      return;
    }
    setUploading(true);
    setProgress(0);
    try {
      const mediaUrl = await uploadMediaFile(mediaFile, "posts", setProgress, {
        target: mediaUploadTarget,
        qrCanvas: qrCodeRef.current,
        watermarkEnabled,
        watermarkSettings: imageWatermarkSettings,
      });
      const { error: insertError } = await supabase.from("posts").insert({
        author_id: user.id,
        title: title.trim(),
        caption: caption.trim(),
        location: location.trim(),
        category,
        media_type: getStoryMediaKind(mediaFile),
        media_url: mediaUrl,
        published,
      });
      if (insertError) throw insertError;
      setNotice(published ? "روایت منتشر شد و در فید همه دیده می‌شود." : "پیش‌نویس روایت ذخیره شد.");
      setTitle("");
      setCaption("");
      setLocation("");
      setMediaFile(null);
      setMediaUploadTarget(null);
      setProgress(0);
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "انتشار روایت انجام نشد.");
    } finally {
      setUploading(false);
    }
  };

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setSavingSettings(true);
    setError("");
    const { error: saveError } = await supabase.from("site_settings").update({
      bank_name: settings.bank_name.trim(),
      card_holder: settings.card_holder.trim(),
      card_number: settings.card_number.replace(/[^\d]/g, ""),
      iban: settings.iban.trim().toUpperCase(),
      donation_message: settings.donation_message.trim(),
    }).eq("id", 1);
    setSavingSettings(false);
    if (saveError) setError("تنظیمات پرداخت ذخیره نشد؛ دسترسی مدیر یا اتصال را بررسی کن.");
    else setNotice("اطلاعات پرداخت به‌روز شد و برای همهٔ کاربران قابل مشاهده است.");
  };

  const saveMusic = async () => {
    if (!supabase || !musicFile) return;
    setSavingMusic(true);
    setError("");
    setNotice("");
    setMusicProgress(0);
    try {
      const url = await uploadMediaFile(musicFile, "music", setMusicProgress);
      const { error: updateError } = await supabase.from("site_settings").update({
        music_url: url,
        music_title: musicFile.name.replace(/\.[^.]+$/, ""),
        music_enabled: true,
      }).eq("id", 1);
      if (updateError) throw updateError;
      setSettings((current) => ({
        ...current,
        music_url: url,
        music_title: musicFile.name.replace(/\.[^.]+$/, ""),
        music_enabled: true,
      }));
      setMusicFile(null);
      setNotice("موسیقی برای همهٔ بازدیدکنندگان انتخاب شد.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "بارگذاری موسیقی انجام نشد.");
    } finally {
      setSavingMusic(false);
    }
  };

  const changeMusicEnabled = async (enabled: boolean) => {
    if (!supabase) return;
    setSettings((current) => ({ ...current, music_enabled: enabled }));
    const { error: updateError } = await supabase.from("site_settings").update({ music_enabled: enabled }).eq("id", 1);
    if (updateError) {
      setSettings((current) => ({ ...current, music_enabled: !enabled }));
      setError("وضعیت پخش موسیقی ذخیره نشد.");
    } else {
      setNotice(enabled ? "موسیقی برای همه فعال شد." : "پخش موسیقی برای همه متوقف شد.");
    }
  };

  const moderateComment = async (id: string, visible: boolean) => {
    if (!supabase) return;
    const { error: updateError } = await supabase.from("comments").update({ visible }).eq("id", id);
    if (updateError) setError("به‌روزرسانی نظر انجام نشد.");
    else {
      setNotice(visible ? "نظر منتشر شد." : "نظر از فید پنهان شد.");
      await loadData();
    }
  };

  const updateRequestStatus = async (id: string, payment_status: SupportRequest["payment_status"]) => {
    if (!supabase) return;
    const { error: updateError } = await supabase.from("support_requests").update({ payment_status }).eq("id", id);
    if (updateError) setError("وضعیت درخواست پرداخت تغییر نکرد.");
    else {
      setNotice("وضعیت درخواست حمایت به‌روز شد.");
      await loadData();
    }
  };

  const deletePost = async (id: string) => {
    if (!supabase) return;
    const { error: deleteError } = await supabase.from("posts").delete().eq("id", id);
    if (deleteError) setError("حذف روایت انجام نشد.");
    else {
      setNotice("روایت حذف شد.");
      await loadData();
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof Home; count?: number }[] = [
    { id: "overview", label: "نمای کلی", icon: Home },
    { id: "publish", label: "انتشار روایت", icon: ImagePlus },
    { id: "organization", label: "اعطای سمت", icon: UsersRound },
    { id: "comments", label: "نظرها", icon: MessageCircle, count: pendingCount },
    { id: "support", label: "حمایت‌ها", icon: HeartHandshake },
    { id: "settings", label: "تنظیمات سایت", icon: Settings2 },
  ];

  if (loading || (role === "admin" && loadingData)) {
    return <main className="admin-loading"><span className="spinner" /><span>فضای مدیریت در حال آماده شدن است…</span></main>;
  }

  if (!user) {
    return (
      <main className="admin-gate">
        <div className="admin-gate-card">
          <span className="auth-icon"><Shield size={23} /></span>
          <span className="eyebrow">فضای خصوصی تیم</span>
          <h1>برای ورود به پنل، اول وارد حساب شو</h1>
          <p>پنل مدیریت فقط برای ایمیل مدیر ثبت‌شده در Supabase باز می‌شود.</p>
          <Link className="button button-primary full-button" href="/login">ورود به حساب <ArrowLeft size={17} /></Link>
          <Link className="back-home-link" href="/">بازگشت به سایت</Link>
        </div>
      </main>
    );
  }

  if (role !== "admin") {
    return (
      <main className="admin-gate">
        <div className="admin-gate-card">
          <span className="auth-icon"><CircleAlert size={23} /></span>
          <span className="eyebrow">دسترسی محدود</span>
          <h1>این بخش مخصوص مدیر است</h1>
          <p>حساب {user.email} دسترسی مدیریت ندارد. اگر باید مدیر باشی، ایمیل ثبت‌شده را با مالک Supabase بررسی کن.</p>
          <Link className="button button-secondary full-button" href="/">برگشت به روایت‌ها <ArrowLeft size={17} /></Link>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-layout">
      {mobileNavOpen && <button className="admin-sidebar-backdrop" type="button" aria-label="بستن منوی مدیریت" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`admin-sidebar${mobileNavOpen ? " mobile-open" : ""}`} onClick={() => setMobileNavOpen(false)}>
        <Link href="/" className="admin-brand"><BrandMark /><span><b>اتاق فرمان</b><small>فرهنگ‌نما / مدیر</small></span></Link>
        <div className="admin-side-label">مدیریت جامعه</div>
        <nav className="admin-nav" id="admin-navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" title={item.label} aria-label={item.label} className={tab === item.id ? "active" : ""} onClick={() => { if (item.id === "organization") { window.location.href = "/admin/organization"; return; } setTab(item.id); setError(""); setNotice(""); }}>
                <Icon size={18} /><span>{item.label}</span>
                {!!item.count && <small>{amountFormat.format(item.count)}</small>}
                {tab === item.id && <ChevronLeft className="nav-arrow" size={15} />}
              </button>
            );
          })}
        </nav>
        <div className="admin-side-bottom">
          <Link href="/admin/users" className="back-site-link"><UsersRound size={15} /> فهرست کاربران و آخرین ورود</Link>
          <Link href="/admin/polls" className="back-site-link"><MessageCircle size={15} /> مدیریت نظرسنجی</Link>
          <Link href="/admin/projects" className="back-site-link"><Home size={15} /> مدیریت پروژه‌ها</Link>
          <Link href="/admin/dialogue" className="back-site-link"><MessageCircle size={15} /> میز کار پرسش‌وپاسخ</Link>
          <Link href="/admin/activity" className="back-site-link"><Activity size={15} /> مرکز نظارت زنده</Link>
          <Link href="/admin/organization" className="back-site-link"><UsersRound size={15} /> سازمان و انتصاب‌ها</Link>
          <Link href="/admin/operations" className="back-site-link"><BadgeCheck size={15} /> محتوا و پشتیبانی</Link>
          <Link href="/admin/finance" className="back-site-link"><Banknote size={15} /> دفتر مالی و کمپین‌ها</Link>
          <Link href="/admin/finance/showcase" className="back-site-link"><ImagePlus size={15} /> مدیریت نمایشگاه فرهنگی</Link>
          <Link href="/admin/chat" className="back-site-link"><MessageCircle size={15} /> میز گفت‌وگوی زنده</Link>
          <div className="secure-indicator"><span /><div><b>اتصال امن</b><small>سطح دسترسی مدیر</small></div></div>
          <Link href="/" className="back-site-link">بازگشت به سایت <ArrowLeft size={15} /></Link>
        </div>
      </aside>

      <section className="admin-workspace">
        <header className="admin-topbar">
          <button className="admin-menu-trigger" type="button" aria-label={mobileNavOpen ? "بستن منوی مدیریت" : "باز کردن منوی مدیریت"} aria-expanded={mobileNavOpen} aria-controls="admin-navigation" onClick={() => setMobileNavOpen((open) => !open)}><Menu size={20} /></button>
          <div>
            <div className="breadcrumb"><span>فرهنگ‌نما</span><ChevronLeft size={14} /><b>{navItems.find((item) => item.id === tab)?.label}</b></div>
            <span className="admin-top-caption">خوش آمدی، {profile?.display_name || "مدیر"}؛ هر روایت می‌تواند یک چراغ باشد.</span>
          </div>
          <div className="admin-top-actions">
            <span className="live-pill"><span /> سایت فعال</span>
            <Link className="admin-avatar" href="/profile" title="پروفایل مدیر">{profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile?.display_name?.[0] || "م"}</Link>
          </div>
        </header>

        <div className="admin-content">
          {notice && <div className="admin-alert success"><Check size={16} />{notice}<button type="button" onClick={() => setNotice("")}><X size={15} /></button></div>}
          {error && <div className="admin-alert error"><CircleAlert size={16} />{error}<button type="button" onClick={() => setError("")}><X size={15} /></button></div>}
          {tab === "overview" && (
            <section className="admin-overview">
              <div className="admin-greeting-row">
                <div><span className="eyebrow">نگاهی به کارهای امروز</span><h1>از همین‌جا، روایت بعدی را بساز</h1><p>محتوا، گفت‌وگوها، پشتیبانی و صدای پس‌زمینه را در یک جا مدیریت کن.</p></div>
                <div className="admin-greeting-actions">
                  <Link className="button button-outline" href="/admin/organization"><UsersRound size={17} /> مدیریت اعضا و اعطای سمت</Link>
                  <button className="button button-primary" type="button" onClick={() => setTab("publish")}><ImagePlus size={17} /> انتشار روایت تازه</button>
                </div>
              </div>
              <AdminActivityCenter embedded overviewStats={{
                posts: stats.posts,
                comments: stats.comments,
                supports: stats.supports,
                musicLabel: settings.music_enabled && settings.music_url ? "روشن" : "خاموش",
              }} />
              <div className="admin-overview-grid">
                <section className="admin-surface recent-posts">
                  <div className="surface-heading"><div><span className="eyebrow">آخرین انتشارها</span><h2>روایت‌های تازه</h2></div><button className="text-link" type="button" onClick={() => setTab("publish")}>مدیریت روایت‌ها <ArrowLeft size={14} /></button></div>
                  {posts.length ? posts.slice(0, 4).map((post) => <div className="recent-post-row" key={post.id}><span className="recent-post-media">{post.media_type === "video" ? <Video size={16} /> : <FileImage size={16} />}</span><div><strong>{post.title}</strong><small>{post.category} · {new Date(post.created_at).toLocaleDateString("fa-IR")}</small></div><span className={"status-pill" + (post.published ? " published" : " draft")}>{post.published ? "منتشرشده" : "پیش‌نویس"}</span></div>) : <div className="surface-empty"><ImagePlus size={22} /><p>هنوز روایتی منتشر نشده؛ اولین قصه را تو شروع کن.</p></div>}
                </section>
                <section className="admin-surface quick-actions">
                  <div className="surface-heading"><div><span className="eyebrow">دسترسی‌های سریع</span><h2>کارهای روزمره</h2></div><AudioLines size={21} className="heading-soft-icon" /></div>
                  <button type="button" onClick={() => setTab("comments")}><span className="quick-action-icon"><MessageCircle size={17} /></span><span><b>بررسی نظرها</b><small>انتشار گفت‌وگوهای در صف</small></span><ChevronLeft size={16} /></button>
                  <button type="button" onClick={() => setTab("support")}><span className="quick-action-icon amber"><HeartHandshake size={17} /></span><span><b>پیگیری همراهی‌ها</b><small>تطبیق کارت‌به‌کارت‌ها</small></span><ChevronLeft size={16} /></button>
                  <button type="button" onClick={() => setTab("settings")}><span className="quick-action-icon violet"><Music2 size={17} /></span><span><b>موسیقی و اطلاعات کارت</b><small>تنظیم برای همهٔ بازدیدکننده‌ها</small></span><ChevronLeft size={16} /></button>
                  <div className="admin-note"><Shield size={16} /><span>دسترسی مدیر در پایگاه داده جدا از اطلاعات پروفایل نگه‌داری می‌شود.</span></div>
                </section>
              </div>
            </section>
          )}

          {tab === "publish" && (
            <section className="admin-publish">
              <div className="admin-section-heading"><div><span className="eyebrow">ثبت از گوشی یا رایانه</span><h1>روایت تازه را به جمع بسپار</h1><p>عکس یا ویدیو را انتخاب کن؛ انتشار فوری یا نگه‌داری به‌صورت پیش‌نویس دست خودت است.</p></div></div>
              <AdminBatchUploader userId={user.id} onComplete={loadData} />
              <details className="batch-legacy-details">
                <summary>انتشار تک‌فایلی و ویدیو · حفظ ابزارهای قبلی</summary>
                <p>برای انتشار ویدیو یا استفاده از تنظیمات پیشرفتهٔ قبلی واترمارک، این بخش را باز کن.</p>
              <div className="publish-layout">
                <form className="admin-surface publish-form" onSubmit={(event) => void publishPost(event)}>
                  <div className="form-title-row"><span className="step-dot">۰۱</span><div><b>اطلاعات روایت</b><small>چند خط برای معرفی این کار</small></div></div>
                  <label className="field"><span>عنوان روایت</span><input className="plain-input" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={100} placeholder="مثلاً یک عصر قصه‌خوانی در محله" /></label>
                  <label className="field"><span>توضیح کوتاه</span><textarea className="plain-input" rows={4} value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={600} placeholder="از این کار فرهنگی بگو؛ چه شد و چه کسانی همراه بودند؟" /></label>
                  <div className="admin-field-grid">
                    <label className="field"><span>دسته‌بندی</span><select className="plain-input" value={category} onChange={(event) => setCategory(event.target.value)}><option>گزارش تصویری</option><option>روایت محلی</option><option>تراکت فرهنگی</option><option>همراهی محله</option><option>برنامهٔ آموزشی</option></select></label>
                    <label className="field"><span>محل اجرا</span><input className="plain-input" value={location} onChange={(event) => setLocation(event.target.value)} maxLength={80} placeholder="محله یا شهر" /></label>
                  </div>
                  <div className="upload-divider"><span className="step-dot">۰۲</span><div><b>رسانهٔ روایت</b><small>در فید مثل تصویر یا ویدیو پخش می‌شود</small></div></div>
                  <label className={"media-drop" + (mediaFile ? " has-file" : "")}>
                    <input
                      type="file"
                      
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const selected = event.target.files?.[0] || null;
                        setMediaFile(selected);
                        setMediaUploadTarget(selected?.type.startsWith("image/") ? createMediaUploadTarget(selected, "posts") : null);
                      }}
                    />
                    {mediaFile && previewUrl ? (
                      <div className="media-preview">
                        {getStoryMediaKind(mediaFile) === "video" ? <video src={previewUrl} muted playsInline /> : getStoryMediaKind(mediaFile) === "image" ? <img src={previewUrl} alt="پیش‌نمایش انتخاب‌شده" /> : <span className="preview-file-generic">پیوست فایل · {mediaFile.type || "قالب ناشناخته"}</span>}
                        <span className="preview-file-info">{mediaFile.name} · {amountFormat.format(Math.ceil(mediaFile.size / (1024 * 1024)))} مگابایت</span>
                        <span className="change-file-button"><Upload size={14} /> تعویض فایل</span>
                      </div>
                    ) : (
                      <span className="drop-content">
                        <span className="drop-icon"><ImagePlus size={23} /></span>
                        <b>برای انتخاب فایل کلیک کن</b>
                        <small>هر نوع فایل با هر پسوند · برای چند فایل، از انتخاب‌گر دسته‌جمعی بالا استفاده کن</small>
                        <span className="format-pills"><i>JPG</i><i>PNG</i><i>MP4</i><i>WEBM</i><i>MOV</i></span>
                      </span>
                    )}
                  </label>
                  {mediaFile?.type.startsWith("image/") && <fieldset className="image-watermark-options" disabled={uploading}>
                    <legend>امضای تصویر</legend>
                    <label className="image-watermark-toggle">
                      <input type="checkbox" checked={watermarkEnabled} onChange={(event) => setWatermarkEnabled(event.target.checked)} />
                      <span><b>افزودن واترمارک فرهنگ‌نما</b><small>نام فرهنگ‌نما روی تصویر می‌آید و QR به نشانی سایت وصل می‌شود.</small></span>
                    </label>
                    {watermarkEnabled && <div className="image-watermark-styles">
                      <label className={"image-watermark-style" + (watermarkStyle === "transparent" ? " is-selected" : "")}>
                        <input type="radio" name="image-watermark-style" value="transparent" checked={watermarkStyle === "transparent"} onChange={() => setWatermarkStyle("transparent")} />
                        <span><b>QR شفاف</b><small>بدون زمینه؛ اسکن آن به روشنایی و جزئیات عکس بستگی دارد.</small></span>
                      </label>
                      <label className={"image-watermark-style" + (watermarkStyle === "soft-background" ? " is-selected" : "")}>
                        <input type="radio" name="image-watermark-style" value="soft-background" checked={watermarkStyle === "soft-background"} onChange={() => setWatermarkStyle("soft-background")} />
                        <span><b>QR با زمینهٔ روشن کم‌رنگ</b><small>زمینهٔ نیمه‌شفاف، خوانایی اسکن را بهتر می‌کند.</small></span>
                      </label>
                    </div>}
                    {watermarkEnabled && <div className="watermark-editor">
                      <section className="watermark-position-control">
                        <div className="watermark-control-heading"><b>جای QR روی عکس</b><small>جایگاه پیشنهادی: {recommendedWatermarkPosition || "در حال تحلیل"}</small></div>
                        <div className="watermark-position-grid" role="group" aria-label="جای QR روی عکس">
                          {imageWatermarkPositions.map((position) => <button
                            key={position.value}
                            type="button"
                            className={"watermark-position-button" + (watermarkPosition === position.value ? " is-selected" : "") + (watermarkRecommendation?.position === position.value ? " is-recommended" : "")}
                            aria-label={position.label}
                            aria-pressed={watermarkPosition === position.value}
                            title={position.label + (watermarkRecommendation?.position === position.value ? " · پیشنهاد هوشمند" : "")}
                            onClick={() => setWatermarkPosition(position.value)}
                          ><span className="watermark-position-dot" /></button>)}
                        </div>
                      </section>
                      <div className="watermark-range-grid">
                        <label className="watermark-range-control">
                          <span><b>اندازهٔ QR</b><strong>{amountFormat.format(watermarkSizePercent)}٪</strong></span>
                          <input type="range" min="18" max="55" step="1" value={watermarkSizePercent} onChange={(event) => setWatermarkSizePercent(Number(event.target.value))} />
                          <small>درصدی از ضلع کوتاه تصویر</small>
                        </label>
                        <label className="watermark-range-control">
                          <span><b>شفافیت QR</b><strong>{amountFormat.format(watermarkQrOpacity)}٪</strong></span>
                          <input type="range" min="50" max="100" step="1" value={watermarkQrOpacity} onChange={(event) => setWatermarkQrOpacity(Number(event.target.value))} />
                          <small>مقدار بالاتر، اسکن آسان‌تر</small>
                        </label>
                        <label className="watermark-range-control">
                          <span><b>شفافیت نوشته</b><strong>{amountFormat.format(watermarkTextOpacity)}٪</strong></span>
                          <input type="range" min="5" max="38" step="1" value={watermarkTextOpacity} onChange={(event) => setWatermarkTextOpacity(Number(event.target.value))} />
                          <small>نام فرهنگ‌نما در سراسر تصویر</small>
                        </label>
                        {watermarkStyle === "soft-background" && <label className="watermark-range-control">
                          <span><b>زمینهٔ QR</b><strong>{amountFormat.format(watermarkBackgroundOpacity)}٪</strong></span>
                          <input type="range" min="55" max="100" step="1" value={watermarkBackgroundOpacity} onChange={(event) => setWatermarkBackgroundOpacity(Number(event.target.value))} />
                          <small>زمینهٔ پررنگ‌تر، کنتراست QR را بیشتر می‌کند</small>
                        </label>}
                      </div>
                      <label className="image-watermark-toggle watermark-auto-contrast">
                        <input type="checkbox" checked={watermarkAutoContrast} onChange={(event) => setWatermarkAutoContrast(event.target.checked)} />
                        <span><b>تغییر خودکار رنگ برای کنتراست بهتر</b><small>روشنایی و جزئیات محل QR و کل عکس بررسی می‌شود.</small></span>
                      </label>
                      {watermarkAutoContrast ? <div className="watermark-contrast-note">
                        <span className="watermark-color-chip" style={{ background: adaptiveWatermarkColors.qrColor }} />
                        <span>رنگ QR: {adaptiveWatermarkColors.qrContrast} · جزئیات این بخش: {selectedWatermarkRegion ? detailLevelLabel(selectedWatermarkRegion.detail) : "در حال تحلیل"}</span>
                        {watermarkStyle === "soft-background" && <span className="watermark-color-chip" style={{ background: adaptiveWatermarkColors.backgroundColor }} title="رنگ زمینهٔ QR" />}
                      </div> : <div className="watermark-color-controls">
                        <label>رنگ QR<input type="color" value={manualQrColor} onChange={(event) => setManualQrColor(event.target.value)} /></label>
                        <label>رنگ نوشته<input type="color" value={manualTextColor} onChange={(event) => setManualTextColor(event.target.value)} /></label>
                        <label>خط دور نوشته<input type="color" value={manualTextOutlineColor} onChange={(event) => setManualTextOutlineColor(event.target.value)} /></label>
                        {watermarkStyle === "soft-background" && <label>رنگ زمینه<input type="color" value={manualBackgroundColor} onChange={(event) => setManualBackgroundColor(event.target.value)} /></label>}
                      </div>}
                      <div className="watermark-recommendation">
                        <div><b>پیشنهاد ویژهٔ همین عکس</b><small>{watermarkAnalysis ? `روشنایی QR ${selectedWatermarkRegion?.brightness ?? 0} از ۲۵۵ · جزئیات کلی ${detailLevelLabel(watermarkAnalysis.detail)}` : watermarkAnalyzing ? "در حال بررسی روشنایی و جزئیات عکس…" : "تحلیل عکس در دسترس نیست؛ مقدارهای فعلی حفظ می‌شوند."}</small></div>
                        {watermarkRecommendation && <p>جایگاه {recommendedWatermarkPosition} · اندازه {amountFormat.format(watermarkRecommendation.sizePercent)}٪ · QR {amountFormat.format(watermarkRecommendation.qrOpacity)}٪ · نوشته {amountFormat.format(watermarkRecommendation.textOpacity)}٪</p>}
                        {watermarkRecommendation && <button type="button" className="button button-outline" onClick={applyWatermarkRecommendation}>اعمال پیشنهاد هوشمند</button>}
                        {watermarkRecommendation && (watermarkSizePercent < watermarkRecommendation.sizePercent - 4 || watermarkQrOpacity < watermarkRecommendation.qrOpacity - 6 || (watermarkStyle === "soft-background" && watermarkBackgroundOpacity < watermarkRecommendation.backgroundOpacity - 6)) && <small className="watermark-scan-warning">اندازه یا شفافیت فعلی از مقدار پیشنهادی کمتر است و اسکن ممکن است دشوارتر شود.</small>}
                      </div>
                    </div>}
                  </fieldset>}
                  {mediaUploadTarget && watermarkEnabled && <span className="signature-qr-source" aria-hidden="true"><QRCodeCanvas ref={qrCodeRef} value="https://farhangnama.vercel.app" size={256} level="M" bgColor="transparent" fgColor="#111111" /></span>}
                  {uploading && <div className="upload-progress"><div><span>در حال بارگذاریِ امن</span><b>{amountFormat.format(progress)}٪</b></div><span className="progress-track"><i style={{ width: progress + "%" }} /></span></div>}
                  <label className="publish-toggle">
                    <input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} />
                    <span className="toggle-track" />
                    <span><b>هم‌زمان در فید منتشر شود</b><small>با خاموش کردن، روایت فقط پیش‌نویس می‌ماند.</small></span>
                  </label>
                  <button className="button button-primary full-button" type="submit" disabled={uploading || (watermarkEnabled && watermarkAnalyzing) || !mediaFile || !title.trim()}>
                    {uploading ? <><LoaderCircle className="spin" size={16} /> در حال بارگذاری</> : <>{published ? <Send size={16} /> : <Save size={16} />}{published ? "انتشار روایت" : "ذخیرهٔ پیش‌نویس"}<ArrowLeft size={16} /></>}
                  </button>
                </form>
                <aside className="publish-aside">
                  <div className="admin-surface preview-tip-card"><span className="tip-illustration"><Film size={25} /></span><span className="eyebrow">قابِ روایت</span><h3>تصویرها را زنده ببین</h3><p>فایل‌های ویدیویی مستقیم در صفحه پخش می‌شوند. مخاطب می‌تواند مکث کند و ۱۰ ثانیه جلو یا عقب برود.</p><div className="tip-rule" /><small><Clock3 size={14} /> بارگذاری ۱۰۰ مگابایت بسته به اینترنت چند دقیقه زمان می‌برد.</small></div>
                  <div className="publish-privacy"><Shield size={16} /><span>فقط مدیر می‌تواند فایل اضافه یا حذف کند. رسانه‌های منتشرشده برای پخش عمومی در دسترس هستند.</span></div>
                </aside>
              </div>
              </details>
              <div className="admin-surface all-posts-card">
                <div className="surface-heading"><div><span className="eyebrow">مدیریت محتوا</span><h2>همهٔ روایت‌ها <small>{amountFormat.format(posts.length)}</small></h2></div><button type="button" className="icon-button" onClick={() => void loadData()} aria-label="تازه‌سازی"><LoaderCircle size={17} /></button></div>
                {posts.map((post) => (
                  <div className="admin-post-row" key={post.id}>
                    <span className="admin-post-type">{post.media_type === "video" ? <Video size={17} /> : <FileImage size={17} />}</span>
                    <div className="admin-post-main"><b>{post.title}</b><small>{post.category} · {post.location || "بدون محل"}</small></div>
                    <button className={"status-pill" + (post.published ? " published" : " draft")} type="button" onClick={async () => {
                      if (!supabase) return;
                      const { error: updateError } = await supabase.from("posts").update({ published: !post.published }).eq("id", post.id);
                      if (updateError) setError("وضعیت انتشار تغییر نکرد.");
                      else await loadData();
                    }}>{post.published ? "منتشرشده" : "پیش‌نویس"}</button>
                    <button className="danger-icon-button" type="button" aria-label="حذف روایت" onClick={() => void deletePost(post.id)}><Trash2 size={16} /></button>
                  </div>
                ))}
                {!posts.length && <div className="surface-empty"><ImagePlus size={20} /><p>روایتی ثبت نشده است.</p></div>}
              </div>
            </section>
          )}

          {tab === "comments" && (
            <section className="admin-moderation">
              <div className="admin-section-heading"><div><span className="eyebrow">گفت‌وگوی امن و محترمانه</span><h1>نظرهایی که منتظر تو هستند</h1><p>نظرهای تازه تا زمان بررسی در سایت نمایش داده نمی‌شوند.</p></div><div className="moderation-count">{amountFormat.format(pendingCount)} نظرِ باز</div></div>
              <div className="admin-surface moderation-list">
                {comments.length ? comments.map((item) => (
                  <article className={"moderation-row" + (item.visible ? " is-visible" : "")} key={item.id}>
                    <span className="comment-avatar">{item.profiles?.display_name?.[0] || "ه"}</span>
                    <div className="moderation-copy"><div className="moderation-meta"><b>{item.profiles?.display_name || "همراه فرهنگ"}</b><span>{item.visible ? "منتشرشده" : "در انتظار بررسی"}</span><small>{new Date(item.created_at).toLocaleDateString("fa-IR")}</small></div><p>{item.content}</p><small>در روایت «{item.posts?.title || "روایت حذف‌شده"}»</small></div>
                    <div className="moderation-actions">{item.visible ? <button className="button button-secondary compact" type="button" onClick={() => void moderateComment(item.id, false)}>پنهان کردن</button> : <button className="button button-primary compact" type="button" onClick={() => void moderateComment(item.id, true)}><Check size={15} /> انتشار</button>}<button className="danger-icon-button" type="button" aria-label="حذف نظر" onClick={async () => {
                      if (!supabase) return;
                      const { error: deleteError } = await supabase.from("comments").delete().eq("id", item.id);
                      if (deleteError) setError("حذف نظر انجام نشد.");
                      else await loadData();
                    }}><Trash2 size={16} /></button></div>
                  </article>
                )) : <div className="surface-empty"><MessageCircle size={22} /><p>هنوز نظری ثبت نشده است.</p></div>}
              </div>
            </section>
          )}

          {tab === "support" && (
            <section className="admin-support">
              <div className="admin-section-heading"><div><span className="eyebrow">شفافیتِ همراهی</span><h1>درخواست‌های حمایت</h1><p>هر درخواست را با تراکنش بانکی تطبیق بده و وضعیتش را روشن کن.</p></div><span className="support-honesty"><Shield size={16} /> تا تأیید مدیر، پرداخت قطعی نیست.</span></div>
              <section className="admin-receipt-review">
                <div className="admin-receipt-review-head"><span className="admin-receipt-review-icon"><FileImage size={20} /></span><div><small>صف خصوصی واریزی‌ها</small><h2>فیش‌های ارسالی برای بررسی</h2><p>فقط فیش‌هایی که همراهان فرستاده‌اند؛ فایل‌ها عمومی نیستند.</p></div><b>{amountFormat.format(supportRequests.filter((row) => row.receipt_path).length)}</b></div>
                {supportRequests.some((row) => row.receipt_path) ? (
                  <div className="admin-receipt-review-list">
                    {supportRequests.filter((row) => row.receipt_path).map((request) => (
                      <article className="admin-receipt-review-row" key={request.id}>
                        <span className={"request-status-dot " + request.payment_status} />
                        <div className="admin-receipt-review-person"><b>{request.donor_name || request.profiles?.display_name || "حامی ناشناس"}</b><small>{new Date(request.receipt_uploaded_at || request.created_at).toLocaleString("fa-IR")}</small></div>
                        <strong>{amountFormat.format(request.amount_toman)} <small>تومان</small></strong>
                        {receiptUrls[request.id] ? <a href={receiptUrls[request.id]} target="_blank" rel="noreferrer" className="admin-receipt-open"><FileImage size={15} /> مشاهدهٔ فیش</a> : <span className="admin-receipt-wait">آماده‌سازی فیش…</span>}
                        <select className="status-select" value={request.payment_status} onChange={(event) => void updateRequestStatus(request.id, event.target.value as SupportRequest["payment_status"])}>
                          <option value="awaiting_transfer">در انتظار انتقال</option><option value="under_review">در حال بررسی</option><option value="confirmed">تأیید شد</option><option value="rejected">رد شد</option>
                        </select>
                      </article>
                    ))}
                  </div>
                ) : <div className="admin-receipt-empty"><FileImage size={22} /><b>هنوز فیشی ارسال نشده است</b><small>پس از ارسال اولین فیش، اینجا برای بررسی نمایش داده می‌شود.</small></div>}
              </section>
              <div className="admin-surface support-table-wrap">
                {supportRequests.length ? supportRequests.map((request) => (
                  <article className="support-request-row" key={request.id}>
                    <span className={"request-status-dot " + request.payment_status} />
                    <div className="support-person"><b>{request.donor_name || request.profiles?.display_name || "همراه ناشناس"}</b><small>{new Date(request.created_at).toLocaleString("fa-IR")}</small></div>
                    <strong className="support-amount">{amountFormat.format(request.amount_toman)} <small>تومان</small></strong>
                    <div className="support-reference"><small>پیگیری بانکی</small><b>{request.transfer_reference || "ثبت نشده"}</b></div>
                    {request.items_snapshot?.length ? <div className="support-reference"><small>اقلام چاپی</small><b>{request.items_snapshot.map((item) => item.title + " × " + amountFormat.format(item.quantity) + " " + item.unit_label).join("، ")}</b></div> : null}
                    <select className="status-select" value={request.payment_status} onChange={(event) => void updateRequestStatus(request.id, event.target.value as SupportRequest["payment_status"])}>
                      <option value="awaiting_transfer">در انتظار انتقال</option><option value="under_review">در حال بررسی</option><option value="confirmed">تأیید شد</option><option value="rejected">رد شد</option>
                    </select>
                  </article>
                )) : <div className="surface-empty"><HeartHandshake size={22} /><p>هنوز درخواستی برای حمایت ثبت نشده است.</p></div>}
              </div>
            </section>
          )}

          {tab === "settings" && (
            <section className="admin-settings">
              <div className="admin-section-heading"><div><span className="eyebrow">تجربهٔ مشترکِ همراهان</span><h1>صدا و راه‌های همراهی</h1><p>موسیقی و اطلاعات انتقال وجه از اینجا برای همهٔ بازدیدکننده‌ها تنظیم می‌شود.</p></div></div>
              <div className="settings-grid">
                <form className="admin-surface bank-settings-card" onSubmit={(event) => void saveSettings(event)}>
                  <div className="surface-heading"><div><span className="settings-heading-icon amber"><Banknote size={18} /></span><div><h2>اطلاعات کارت‌به‌کارت</h2><small>این اطلاعات به همهٔ کاربران نمایش داده می‌شود.</small></div></div><span className="public-label">عمومی</span></div>
                  <label className="field"><span>بانک و طرح کارت</span><select className="plain-input" value={settings.bank_name} onChange={(event) => updateSetting("bank_name", event.target.value)}><option value="">انتخاب بانک</option>{BANK_CARD_OPTIONS.map((bank) => <option key={bank.label} value={bank.label}>{bank.label}</option>)}</select></label>
                  <label className="field"><span>نام صاحب حساب</span><input className="plain-input" value={settings.card_holder} onChange={(event) => updateSetting("card_holder", event.target.value)} placeholder="نام مطابق کارت بانکی" /></label>
                  <label className="field"><span>شماره کارت</span><input className="plain-input card-input" inputMode="numeric" dir="ltr" value={settings.card_number} onChange={(event) => updateSetting("card_number", event.target.value.replace(/[^\d\s]/g, "").slice(0, 23))} placeholder="0000 0000 0000 0000" maxLength={23} /></label>
                  <div className={"admin-bank-card-preview bank-theme-"+getBankCardTheme(settings.bank_name)} aria-live="polite">{getBankCardAsset(settings.bank_name) ? <><img className="admin-bank-card-photo" src={getBankCardAsset(settings.bank_name)!.imageUrl} alt={"نمونه کارت فیزیکی "+settings.bank_name} />{getBankCardAsset(settings.bank_name)!.numberOnFront && <strong dir="ltr">{settings.card_number || "0000 0000 0000 0000"}</strong>}<small>به نام {settings.card_holder || "نام صاحب کارت"}</small>{!getBankCardAsset(settings.bank_name)!.numberOnFront && <span className="admin-card-number-below" dir="ltr">{settings.card_number || "0000 0000 0000 0000"}</span>}<em>{getBankCardAsset(settings.bank_name)!.imageCredit}</em></> : <><div className="admin-bank-card-top"><b>{settings.bank_name || "بانک را انتخاب کن"}</b><span>◈</span></div><strong dir="ltr">{settings.card_number || "0000 0000 0000 0000"}</strong><small>به نام {settings.card_holder || "نام صاحب کارت"}</small><em>تصویر کارت فیزیکی این بانک هنوز اضافه نشده است</em></>}</div>
                  <p className="admin-bank-simple-note">همین سه مورد کافی است؛ شماره کارت و نام صاحب آن به شکل یک کارت زیبا در صفحهٔ حمایت نمایش داده می‌شود.</p>
                  <button className="button button-primary full-button" type="submit" disabled={savingSettings}>{savingSettings ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />} ذخیرهٔ اطلاعات پرداخت <ArrowLeft size={16} /></button>
                </form>
                <div className="music-settings-stack">
                  <section className="admin-surface music-settings-card">
                    <div className="surface-heading"><div><span className="settings-heading-icon violet"><Music2 size={18} /></span><div><h2>موسیقیِ سایت</h2><small>یک فایل برای شنیدن در همهٔ صفحه‌ها</small></div></div><span className={"public-label" + (settings.music_enabled ? " is-active" : "")}>{settings.music_enabled ? "فعال" : "خاموش"}</span></div>
                    <div className="current-music-card">
                      <span className="current-music-icon"><AudioLines size={20} /></span>
                      <div><b>{settings.music_title || "هنوز موسیقی انتخاب نشده"}</b><small>{settings.music_url ? "فایل بارگذاری شده و آمادهٔ پخش است." : "فایل MP3 یا M4A از دستگاهت انتخاب کن."}</small></div>
                    </div>
                    <label className="music-file-picker">
                      <input type="file" accept="audio/mpeg,audio/mp3,audio/mp4,audio/aac,audio/ogg,audio/wav,.m4a" onChange={(event) => setMusicFile(event.target.files?.[0] || null)} />
                      <Music2 size={16} /><span>{musicFile ? musicFile.name : "انتخاب فایل موسیقی"}</span><Upload size={15} />
                    </label>
                    {savingMusic && <div className="upload-progress"><div><span>بارگذاری موسیقی</span><b>{amountFormat.format(musicProgress)}٪</b></div><span className="progress-track"><i style={{ width: musicProgress + "%" }} /></span></div>}
                    <button className="button button-secondary full-button" type="button" disabled={!musicFile || savingMusic} onClick={() => void saveMusic()}>{savingMusic ? <LoaderCircle size={16} className="spin" /> : <Upload size={16} />} بارگذاری و انتخاب برای همه</button>
                    <div className="music-toggle-row"><div><b>پخش برای همراهان</b><small>مرورگر ممکن است شروع صدا را تا اولین لمس مسدود کند.</small></div><label className="switch"><input type="checkbox" checked={settings.music_enabled} onChange={(event) => void changeMusicEnabled(event.target.checked)} /><span /></label></div>
                  </section>
                  <div className="admin-note big"><CircleAlert size={17} /><span>شماره کارت عمومی است. اطلاعات ورود بانکی یا رمز پویا را هرگز در این بخش وارد نکن. پرداخت آنلاین به اتصال جداگانهٔ درگاه نیاز دارد.</span></div>
                </div>
              </div>
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
