"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Check, CircleAlert, FileImage, ImagePlus, LoaderCircle, Pause, Play, Plus, RotateCcw, Send, ShieldCheck, Square, Trash2, Upload, X } from "lucide-react";
import { createMediaUploadTarget, createWatermarkedImageFile, uploadMediaFile, type MediaUploadControls, type MediaUploadTarget } from "@/lib/upload";
import type { ImageWatermarkSettings } from "@/lib/image-watermark";
import { supabase } from "@/lib/supabase";
import { getStoryMediaKind, getStoryMimeType, prepareStoryMediaParts, type StoryMediaPart } from "@/lib/story-media";
import "./AdminBatchUploader.css";
import "./AdminBatchMotion.css";

type ItemStatus = "queued" | "uploading" | "ready" | "paused" | "done" | "error";
type QueueItem = { id: string; postId: string; file: File; target: MediaUploadTarget; partTargets?: MediaUploadTarget[]; uploadedParts?: StoryMediaPart[]; uploadedMimeType?: string; uploadedUrl?: string; status: ItemStatus; progress: number; error?: string };
type Draft = {
  items: QueueItem[];
  title: string;
  caption: string;
  location: string;
  category: string;
  published: boolean;
  qrEnabled: boolean;
  textEnabled: boolean;
  watermarkText: string;
  textOpacity: number;
  qrOpacity: number;
};

const DRAFT_KEY = "active-story-batch";
const DB_NAME = "farhangnama-admin-media";
const format = new Intl.NumberFormat("fa-IR");

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts");
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("ذخیرهٔ محلی آماده نشد."));
  });
}

async function readDraft(): Promise<Draft | null> {
  const db = await openDraftDb();
  const draft = await new Promise<Draft | null>((resolve, reject) => {
    const request = db.transaction("drafts", "readonly").objectStore("drafts").get(DRAFT_KEY);
    request.onsuccess = () => resolve((request.result as Draft | undefined) || null);
    request.onerror = () => reject(request.error);
  });
  if (!draft) { db.close(); return null; }

  // File blobs live in their own object store. Reading queue metadata no longer
  // clones every large video again after each progress/status update.
  const legacyFiles: Array<{ id: string; file?: File }> = [];
  const items = await Promise.all(draft.items.map(async (item) => {
    const storedFile = await new Promise<File | undefined>((resolve, reject) => {
      const request = db.transaction("files", "readonly").objectStore("files").get(item.id);
      request.onsuccess = () => resolve(request.result as File | undefined);
      request.onerror = () => reject(request.error);
    });
    if (!storedFile && item.file) legacyFiles.push({ id: item.id, file: item.file });
    return { ...item, file: storedFile || item.file };
  }));
  db.close();

  // Migrate only legacy entries that have not yet been copied to the file store.
  if (legacyFiles.length) await storeDraftFiles(legacyFiles);
  return { ...draft, items } as Draft;
}

async function writeDraft(draft: Draft): Promise<void> {
  const db = await openDraftDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("drafts", "readwrite");
    const metadata = {
      ...draft,
      items: draft.items.map(({ file: _file, ...item }) => item),
    };
    transaction.objectStore("drafts").put(metadata, DRAFT_KEY);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error("ذخیرهٔ صف ناموفق بود.")); };
  });
}

async function storeDraftFiles(items: Array<{ id: string; file?: File }>): Promise<void> {
  const db = await openDraftDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("files", "readwrite");
    const store = transaction.objectStore("files");
    for (const item of items) if (item.file) store.put(item.file, item.id);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error("ذخیرهٔ فایل‌های صف ناموفق بود.")); };
  });
}

async function removeDraft(): Promise<void> {
  const current = await readDraft();
  const db = await openDraftDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["drafts", "files"], "readwrite");
    transaction.objectStore("drafts").delete(DRAFT_KEY);
    for (const item of current?.items || []) transaction.objectStore("files").delete(item.id);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error("پاک‌سازی صف ناموفق بود.")); };
  });
}

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
}

export function AdminBatchUploader({ userId, onComplete }: { userId: string; onComplete: () => void | Promise<void> }) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("گزارش تصویری");
  const [published, setPublished] = useState(true);
  const [qrEnabled, setQrEnabled] = useState(true);
  const [textEnabled, setTextEnabled] = useState(true);
  const [watermarkText, setWatermarkText] = useState("فرهنگ‌نما");
  const [textOpacity, setTextOpacity] = useState(20);
  const [qrOpacity, setQrOpacity] = useState(100);
  const [hydrated, setHydrated] = useState(false);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const qrRef = useRef<HTMLCanvasElement>(null);
  const controlsRef = useRef<MediaUploadControls | null>(null);
  const itemsRef = useRef(items);
  const pausedRef = useRef(false);
  const stopRef = useRef(false);
  const draftRef = useRef<Draft | null>(null);

  itemsRef.current = items;

  const settings: ImageWatermarkSettings = useMemo(() => ({
    style: "soft-background",
    position: "bottom-right",
    sizePercent: 26,
    qrOpacity,
    textOpacity,
    backgroundOpacity: 90,
    qrColor: "#111713",
    backgroundColor: "#fffdf6",
    textColor: "#fffdf6",
    textOutlineColor: "#17231d",
    text: watermarkText,
    textEnabled,
  }), [qrOpacity, textOpacity, watermarkText, textEnabled]);

  const makeDraft = useCallback((nextItems = itemsRef.current): Draft => ({
    items: nextItems,
    title,
    caption,
    location,
    category,
    published,
    qrEnabled,
    textEnabled,
    watermarkText,
    textOpacity,
    qrOpacity,
  }), [title, caption, location, category, published, qrEnabled, textEnabled, watermarkText, textOpacity, qrOpacity]);

  const persist = useCallback(async (nextItems = itemsRef.current) => {
    const draft = makeDraft(nextItems);
    draftRef.current = draft;
    await writeDraft(draft);
  }, [makeDraft]);

  useEffect(() => {
    let alive = true;
    void readDraft().then((draft) => {
      if (!alive || !draft) return;
      const recovered = draft.items.map((item) => ({
        ...item,
        postId: item.postId || makeId(),
        uploadedParts: item.uploadedParts || (item.uploadedUrl ? [{ url: item.uploadedUrl, filename: item.file.name, mime_type: getStoryMimeType(item.file), size: item.file.size, index: 1, total: 1 }] : []),
        status: item.status === "done" ? "done" as const : item.uploadedUrl ? "ready" as const : "queued" as const,
        progress: item.status === "done" ? 100 : 0,
      }));
      setItems(recovered);
      setTitle(draft.title || "");
      setCaption(draft.caption || "");
      setLocation(draft.location || "");
      setCategory(draft.category || "گزارش تصویری");
      setPublished(draft.published !== false);
      setQrEnabled(draft.qrEnabled !== false);
      setTextEnabled(draft.textEnabled !== false);
      setWatermarkText(draft.watermarkText || "فرهنگ‌نما");
      setTextOpacity(draft.textOpacity ?? 20);
      setQrOpacity(draft.qrOpacity ?? 100);
      setMessage("پیش‌نویس آپلود قبلی بازیابی شد؛ فایل‌های تکمیل‌شده دوباره ارسال نمی‌شوند.");
    }).catch(() => {
      if (alive) setError("بازیابی صف قبلی ممکن نشد؛ اگر مرورگر اجازهٔ ذخیره‌سازی نمی‌دهد، فایل‌ها را دوباره انتخاب کن.");
    }).finally(() => { if (alive) setHydrated(true); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void persist().catch(() => setError("ذخیرهٔ وضعیت صف در مرورگر انجام نشد."));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [hydrated, persist]);

  const updateItem = useCallback((id: string, patch: Partial<QueueItem>) => {
    const next = itemsRef.current.map((item) => item.id === id ? { ...item, ...patch } : item);
    itemsRef.current = next;
    setItems(next);
    // Progress events can fire many times per second; persist only meaningful checkpoints.
    // The tus client separately stores its resumable upload URL between progress updates.
    const shouldPersist = Object.keys(patch).some((key) => key !== "progress");
    if (shouldPersist) {
      void writeDraft(makeDraft(next)).catch(() => setError("ذخیرهٔ وضعیت فایل انجام نشد."));
    }
  }, [makeDraft]);

  const addFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selected.length) return;
    const accepted: QueueItem[] = [];
    const rejected: string[] = [];
    for (const file of selected) {
      if (!file.name || file.size <= 0) {
        rejected.push((file.name || "فایل بدون نام") + " (فایل خالی یا نامعتبر)");
        continue;
      }
      accepted.push({ id: makeId(), postId: makeId(), file, target: createMediaUploadTarget(file, "posts"), status: "queued", progress: 0 });
    }
    const next = [...itemsRef.current, ...accepted];
    setItems(next);
    try {
      // Persist each selected File once; later progress writes update only small metadata.
      await storeDraftFiles(accepted);
      await writeDraft(makeDraft(next));
      setMessage(accepted.length ? format.format(accepted.length) + " فایل به صف اضافه شد و ترتیب انتخاب حفظ شد. فایل‌ها جداگانه ذخیره شدند تا صفِ ویدیوهای حجیم سبک بماند." : "");
      setError(rejected.length ? "این فایل‌ها اضافه نشدند: " + rejected.slice(0, 3).join("، ") : "");
    } catch {
      setError("فایل‌ها برای همین نشست انتخاب شدند، اما ذخیرهٔ پایدار آن‌ها در مرورگر ممکن نشد؛ فضای ذخیره‌سازی دستگاه را بررسی کن و صفحه را نبند.");
    }
  };

  const firstPreviewFile = items.find((item) => getStoryMediaKind(item.file) === "image")?.file ?? null;

  useEffect(() => {
    if (!firstPreviewFile) {
      setPreviewUrl("");
      setPreviewBusy(false);
      return;
    }
    let alive = true;
    let generatedUrl = "";
    const originalUrl = URL.createObjectURL(firstPreviewFile);
    setPreviewBusy(true);
    const renderPreview = async () => {
      try {
        if (!qrEnabled && !textEnabled) {
          if (alive) setPreviewUrl(originalUrl);
          return;
        }
        // Keep the live preview deliberately lightweight; the upload output
        // is rendered separately at higher resolution one image at a time.
        const output = await createWatermarkedImageFile(firstPreviewFile, qrEnabled ? qrRef.current : null, {
          ...settings,
          textEnabled,
        }, 1280);
        generatedUrl = URL.createObjectURL(output);
        if (alive) setPreviewUrl(generatedUrl);
      } catch {
        if (alive) setPreviewUrl(originalUrl);
      } finally {
        if (alive) setPreviewBusy(false);
      }
    };
    void renderPreview();
    return () => {
      alive = false;
      URL.revokeObjectURL(originalUrl);
      if (generatedUrl) URL.revokeObjectURL(generatedUrl);
    };
  }, [firstPreviewFile, qrEnabled, textEnabled, settings]);

  const waitUntilResumed = async () => {
    while (pausedRef.current && !stopRef.current) {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
    }
  };

  const startUpload = async () => {
    if (running || !supabase || !title.trim()) {
      if (!title.trim()) setError("برای انتشار دسته‌جمعی، عنوان روایت را بنویس.");
      return;
    }
    const pending = itemsRef.current.filter((item) => item.status !== "done");
    if (!pending.length) {
      setMessage("همهٔ فایل‌های این صف قبلاً منتشر شده‌اند.");
      return;
    }
    setError("");
    setMessage("");
    stopRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    setRunning(true);
    try {
      await persist();
      for (const item of pending) {
        // Preserve uploads completed by the previous single-object queue implementation.
        if (item.uploadedUrl && !item.partTargets?.length && item.uploadedParts?.length === 1) continue;
        await waitUntilResumed();
        if (stopRef.current) break;
        setActiveId(item.id);
        updateItem(item.id, { status: "uploading", progress: 0, error: undefined });
        try {
          let sourceFile = item.file;
          const kind = getStoryMediaKind(item.file);
          if (kind === "image" && (qrEnabled || textEnabled)) {
            try {
              sourceFile = await createWatermarkedImageFile(item.file, qrEnabled ? qrRef.current : null, { ...settings, textEnabled });
            } catch {
              sourceFile = item.file;
              setMessage("قالب تصویر «" + item.file.name + "» در این مرورگر واترمارک‌پذیر نبود؛ فایل اصلی بدون تغییر منتشر می‌شود.");
            }
          }
          const parts = await prepareStoryMediaParts(sourceFile, (percent) => updateItem(item.id, { progress: Math.min(20, Math.round(percent * 0.2)) }));
          const existingTargets = item.partTargets || [];
          const partTargets = existingTargets.length === parts.length ? existingTargets : parts.map((part) => createMediaUploadTarget(part, "posts"));
          let uploadedParts = [...(item.uploadedParts || [])];
          if (!uploadedParts.length && item.uploadedUrl) {
            uploadedParts = [{ url: item.uploadedUrl, filename: item.file.name, mime_type: getStoryMimeType(item.file), size: item.file.size, index: 1, total: 1 }];
          }
          updateItem(item.id, { partTargets, uploadedParts, uploadedMimeType: sourceFile.type || getStoryMimeType(item.file) });

          const totalBytes = parts.reduce((sum, part) => sum + part.size, 0);
          let completedBytes = parts.reduce((sum, part, index) => sum + (uploadedParts[index] ? part.size : 0), 0);
          for (let index = 0; index < parts.length; index += 1) {
            if (uploadedParts[index]) continue;
            await waitUntilResumed();
            if (stopRef.current) break;
            const part = parts[index];
            const mediaUrl = await uploadMediaFile(part, "posts", (percent) => {
              const overall = Math.round(((completedBytes + part.size * percent / 100) / Math.max(1, totalBytes)) * 100);
              updateItem(item.id, { progress: overall });
            }, {
              target: partTargets[index],
              watermarkEnabled: false,
              onUploadCreated: (controls) => {
                controlsRef.current = controls;
                if (stopRef.current) void controls.cancel().catch(() => undefined);
                else if (pausedRef.current) void controls.pause().catch(() => undefined);
              },
            });
            uploadedParts[index] = { url: mediaUrl, filename: part.name, mime_type: part.type || "application/octet-stream", size: part.size, index: index + 1, total: parts.length };
            completedBytes += part.size;
            updateItem(item.id, { uploadedParts: [...uploadedParts], uploadedUrl: uploadedParts[0]?.url, progress: Math.round(completedBytes / Math.max(1, totalBytes) * 100) });
          }
          if (stopRef.current) {
            updateItem(item.id, { status: "queued" });
            break;
          }
          if (uploadedParts.length !== parts.length || uploadedParts.some((part) => !part)) throw new Error("همهٔ بخش‌های فایل هنوز بارگذاری نشده‌اند.");
          updateItem(item.id, { uploadedParts, uploadedUrl: uploadedParts[0]?.url, status: "ready", progress: 100, error: undefined });
        } catch (caught) {
          const reason = caught instanceof Error ? caught.message : "آپلود فایل ناموفق بود.";
          if (reason === "UPLOAD_CANCELLED" || stopRef.current) {
            updateItem(item.id, { status: "queued" });
            break;
          }
          updateItem(item.id, { status: "error", error: reason });
          setError("آپلود «" + item.file.name + "» ناموفق بود؛ صف ادامه پیدا می‌کند و می‌توانی همین فایل را بعداً دوباره تلاش کنی.");
          continue;
        } finally {
          controlsRef.current = null;
        }
      }

      if (!stopRef.current) {
        const readyToPublish = [...itemsRef.current].filter((item) => item.status === "ready" && (item.uploadedParts?.length || item.uploadedUrl)).reverse();
        for (const item of readyToPublish) {
          await waitUntilResumed();
          if (stopRef.current) break;
          setActiveId(item.id);
          try {
            const parts = item.uploadedParts?.length ? item.uploadedParts : [{
              url: item.uploadedUrl!,
              filename: item.file.name,
              mime_type: getStoryMimeType(item.file),
              size: item.file.size,
              index: 1,
              total: 1,
            }];
            const mediaType = getStoryMediaKind(item.file);
            const { error: insertError } = await supabase.from("posts").insert({
              id: item.postId,
              author_id: userId,
              title: title.trim(),
              caption: caption.trim(),
              location: location.trim(),
              category,
              media_type: mediaType,
              media_url: parts[0].url,
              media_parts: parts,
              media_file_name: item.file.name,
              media_size: parts.reduce((sum, part) => sum + part.size, 0),
              media_mime_type: item.uploadedMimeType || getStoryMimeType(item.file),
              published,
            });
            if (insertError) {
              const { data: existing, error: lookupError } = await supabase.from("posts").select("id").eq("id", item.postId).maybeSingle();
              if (lookupError || !existing) throw insertError;
            }
            updateItem(item.id, { status: "done", progress: 100, error: undefined });
          } catch (caught) {
            const reason = caught instanceof Error ? caught.message : "ثبت روایت ناموفق بود.";
            updateItem(item.id, { status: "error", error: reason });
            setError("ثبت روایت «" + item.file.name + "» انجام نشد؛ سایر فایل‌های آماده منتشر می‌شوند و این مورد برای تلاش دوباره باقی می‌ماند.");
            continue;
          }
        }
      }

      const latest = itemsRef.current;
      const completed = latest.filter((item) => item.status === "done").length;
      const remaining = latest.length - completed;
      if (!stopRef.current && remaining === 0) {
        setMessage(format.format(completed) + " فایل با موفقیت منتشر شد.");
        await onComplete();
      } else if (stopRef.current) {
        setMessage("آپلود متوقف شد؛ بخش‌های تکمیل‌شده حفظ شده‌اند و بقیه در صف باقی مانده‌اند.");
      } else if (!error) {
        setMessage(format.format(completed) + " از " + format.format(latest.length) + " فایل منتشر شد.");
      }
    } catch {
      setError("ذخیرهٔ وضعیت صف یا شروع آپلود انجام نشد.");
    } finally {
      setRunning(false);
      setPaused(false);
      pausedRef.current = false;
      setActiveId(null);
      controlsRef.current = null;
    }
  };
  const pauseUpload = async () => {
    pausedRef.current = true;
    setPaused(true);
    try { await controlsRef.current?.pause(); } catch { setError("مکث آپلود انجام نشد؛ اتصال را بررسی کن."); }
  };

  const resumeUpload = () => {
    pausedRef.current = false;
    setPaused(false);
    controlsRef.current?.resume();
  };

  const stopUpload = async () => {
    stopRef.current = true;
    pausedRef.current = false;
    setPaused(false);
    try { await controlsRef.current?.cancel(); } catch { /* the upload loop handles cancellation */ }
  };

  const retryFailed = () => {
    const next = itemsRef.current.map((item) => {
      if (item.status !== "error") return item;
      const complete = item.partTargets?.length
        ? (item.uploadedParts?.length || 0) === item.partTargets.length && !(item.uploadedParts || []).some((part) => !part)
        : Boolean(item.uploadedUrl && item.uploadedParts?.length === 1);
      return { ...item, status: complete ? "ready" as const : "queued" as const, progress: complete ? 100 : 0, error: undefined };
    });
    setItems(next);
    void writeDraft(makeDraft(next));
    setError("");
    setMessage("فایل‌های ناموفق برای تلاش دوباره آماده شدند.");
  };

  const clearQueue = async () => {
    if (running) return;
    setItems([]);
    setPreviewUrl("");
    await removeDraft();
    setMessage("صف آپلود پاک شد.");
    setError("");
  };

  const doneCount = items.filter((item) => item.status === "done").length;
  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
  const totalProgress = items.length ? Math.round(items.reduce((sum, item) => sum + (item.status === "done" || item.status === "ready" ? 100 : item.progress), 0) / items.length) : 0;
  const activeItem = items.find((item) => item.id === activeId);

  return (
    <section className="admin-batch-uploader admin-surface" aria-label="آپلود دسته‌جمعی روایت‌ها">
      <div className="batch-heading">
        <div><span className="batch-kicker"><ShieldCheck size={14} /> استودیوی انتشار رسانه</span><h2>انتشار دسته‌جمعی روایت‌ها</h2><p>هر نوع فایل را یک‌جا انتخاب کن؛ فایل‌های بزرگ خودکار به بخش‌های حداکثر ۱۴۵ مگابایتی تقسیم می‌شوند.</p></div>
        <span className="batch-count"><b>{format.format(items.length)}</b><small>فایل در صف</small></span>
      </div>

      <div className="batch-meta-grid">
        <label><span>عنوان مشترک روایت‌ها</span><input value={title} onChange={(e) => setTitle(e.target.value)} disabled={running} maxLength={100} placeholder="عنوانی برای همهٔ تصاویر" /></label>
        <label><span>دسته‌بندی</span><select value={category} onChange={(e) => setCategory(e.target.value)} disabled={running}><option>گزارش تصویری</option><option>روایت محلی</option><option>تراکت فرهنگی</option><option>همراهی محله</option><option>برنامهٔ آموزشی</option></select></label>
        <label><span>محل اجرا</span><input value={location} onChange={(e) => setLocation(e.target.value)} disabled={running} maxLength={80} placeholder="محله یا شهر (اختیاری)" /></label>
        <label className="batch-caption"><span>توضیح مشترک</span><textarea value={caption} onChange={(e) => setCaption(e.target.value)} disabled={running} rows={2} maxLength={600} placeholder="توضیحی که همراه هر تصویر منتشر می‌شود" /></label>
      </div>

      <div className="batch-watermark">
        <div className="batch-subheading"><div><b>امضای تصویری و واترمارک</b><small>تنظیمات زیر روی تمام تصاویر صف اعمال می‌شود.</small></div><span>پیش‌نمایش زنده</span></div>
        <div className="batch-watermark-grid">
          <div className="batch-watermark-controls">
            <label className="batch-check"><input type="checkbox" checked={qrEnabled} onChange={(e) => setQrEnabled(e.target.checked)} disabled={running} /><span><b>افزودن QR فرهنگ‌نما</b><small>کد قابل اسکن برای ورود به سایت</small></span></label>
            <label className="batch-check"><input type="checkbox" checked={textEnabled} onChange={(e) => setTextEnabled(e.target.checked)} disabled={running} /><span><b>واترمارک تکرارشوندهٔ تمام‌صفحه</b><small>نوشته به‌صورت مورب سراسر عکس را می‌پوشاند.</small></span></label>
            <label className="batch-field"><span>متن واترمارک</span><input value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} maxLength={48} placeholder="متن دلخواه مدیر" disabled={!textEnabled || running} /></label>
            <label className="batch-range"><span>شفافیت نوشته <b>{format.format(textOpacity)}٪</b></span><input type="range" min="5" max="45" value={textOpacity} onChange={(e) => setTextOpacity(Number(e.target.value))} disabled={!textEnabled || running} /></label>
            <label className="batch-range"><span>شفافیت QR <b>{format.format(qrOpacity)}٪</b></span><input type="range" min="50" max="100" value={qrOpacity} onChange={(e) => setQrOpacity(Number(e.target.value))} disabled={!qrEnabled || running} /></label>
          </div>
          <div className="batch-preview">
            {previewUrl ? <img src={previewUrl} alt="پیش‌نمایش زندهٔ واترمارک روی اولین تصویر صف" /> : <div className="batch-preview-empty"><ImagePlus size={25} /><span>برای دیدن پیش‌نمایش، تصویر انتخاب کن</span></div>}
            {previewBusy && <span className="batch-preview-loading"><LoaderCircle size={14} /> در حال به‌روزرسانی پیش‌نمایش</span>}
            <small>این پیش‌نمایش نمونهٔ واقعیِ خروجی تصویر است؛ همین تنظیمات روی همهٔ تصاویر اعمال می‌شود.</small>
          </div>
        </div>
        <span className="batch-qr-source" aria-hidden="true"><QRCodeCanvas ref={qrRef} value="https://farhangnama.vercel.app" size={256} level="M" bgColor="transparent" fgColor="#111111" /></span>
      </div>

      <div className="batch-picker-row">
        <div><b>فایل‌های روایت</b><small>همهٔ پسوندها · تقسیم خودکار فایل‌های بزرگ به بخش‌های ۱۴۵ مگابایتی</small></div>
        <input ref={inputRef} type="file"  multiple disabled={running} onChange={(event) => void addFiles(event)} />
        <button type="button" className="batch-add-button" onClick={() => inputRef.current?.click()} disabled={running}><Plus size={16} /> افزودن فایل‌ها</button>
      </div>

      {items.length > 0 && <>
        <div className="batch-progress-summary"><div><b>{format.format(doneCount)} از {format.format(items.length)} فایل تکمیل شده</b><strong>{format.format(totalProgress)}٪</strong></div><span><i style={{ width: totalProgress + "%" }} /></span><small>حجم کل صف: {format.format(Math.ceil(totalBytes / (1024 * 1024)))} مگابایت</small></div>
        <div className="batch-file-list">
          {items.map((item, index) => <div className={"batch-file-row status-" + item.status} key={item.id}>
            <span className="batch-file-number">{format.format(index + 1)}</span><span className="batch-file-icon"><FileImage size={17} /></span>
            <div className="batch-file-main"><b title={item.file.name}>{item.file.name}</b><small>{format.format(Math.ceil(item.file.size / (1024 * 1024)))} مگابایت · {item.status === "done" ? "منتشر شد" : item.status === "ready" ? "آمادهٔ انتشار" : item.status === "uploading" ? "در حال آپلود" : item.status === "error" ? "ناموفق" : "در صف"}</small>{item.status === "uploading" && <span className="batch-file-track"><i style={{ width: item.progress + "%" }} /></span>}{item.error && <small className="batch-file-error">{item.error}</small>}</div>
            <strong className="batch-file-percent">{format.format(item.status === "done" || item.status === "ready" ? 100 : item.progress)}٪</strong>
            {!running && item.status !== "done" && <button type="button" className="batch-remove" aria-label="حذف فایل از صف" onClick={() => { const next = itemsRef.current.filter((entry) => entry.id !== item.id); setItems(next); void writeDraft(makeDraft(next)); }}><X size={15} /></button>}
          </div>)}
        </div>
      </>}

      {activeItem && <div className="batch-current-file"><LoaderCircle size={15} className={paused ? "" : "batch-spin"} /><span>{paused ? "آپلود مکث شده" : "در حال بارگذاری"}: {activeItem.file.name}</span></div>}
      {message && <div className="batch-message"><Check size={15} />{message}</div>}
      {error && <div className="batch-error"><CircleAlert size={15} />{error}<button type="button" onClick={() => setError("")} aria-label="بستن پیام"><X size={14} /></button></div>}

      <label className="batch-publish-toggle"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} disabled={running} /><span><b>انتشار هم‌زمان در فید</b><small>با خاموش‌کردن، هر تصویر به‌صورت پیش‌نویس ذخیره می‌شود.</small></span></label>
      <div className="batch-actions">
        {!running ? <button type="button" className="batch-start-button" onClick={() => void startUpload()} disabled={!items.some((item) => item.status !== "done") || !title.trim()}><Upload size={16} /> شروع آپلود</button> : paused ? <button type="button" className="batch-start-button" onClick={resumeUpload}><Play size={16} /> ادامهٔ آپلود</button> : <button type="button" className="batch-pause-button" onClick={() => void pauseUpload()}><Pause size={16} /> مکث</button>}
        {running && <button type="button" className="batch-stop-button" onClick={() => void stopUpload()}><Square size={14} /> توقف آپلود</button>}
        {!running && items.some((item) => item.status === "error") && <button type="button" className="batch-secondary-button" onClick={retryFailed}><RotateCcw size={15} /> تلاش دوباره</button>}
        <button type="button" className="batch-secondary-button" onClick={() => inputRef.current?.click()} disabled={running}><Plus size={15} /> افزودن فایل</button>
        {!running && items.length > 0 && <button type="button" className="batch-clear-button" onClick={() => void clearQueue()}><Trash2 size={15} /> پاک‌کردن صف</button>}
      </div>
      <p className="batch-resume-note"><ShieldCheck size={14} /> صف و فایل‌ها در همین مرورگر ذخیره می‌شوند. اگر مرورگر ذخیرهٔ نشانی آپلود را پشتیبانی کند، فایل نیمه‌کاره پس از قطع اینترنت یا بازگشت به سایت از همان نقطه ادامه می‌یابد؛ فایل‌های تکمیل‌شده دوباره منتشر نمی‌شوند.</p>
    </section>
  );
}
