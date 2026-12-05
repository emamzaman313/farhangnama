import * as tus from "tus-js-client";
import { getWatermarkRect, type ImageWatermarkSettings } from "@/lib/image-watermark";
import { supabase } from "@/lib/supabase";

const maxBytes = 150 * 1024 * 1024;

export type MediaUploadTarget = { objectPath: string; publicUrl: string };

export function createMediaUploadTarget(file: File, folder: "posts" | "music" | "avatars"): MediaUploadTarget {
  const originalExtension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : undefined;
  const extension = folder === "posts" && file.type.startsWith("image/")
    ? file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/avif" ? "png" : file.type === "image/jpeg" ? "jpg" : originalExtension
    : originalExtension;
  const objectPath = folder + "/" + crypto.randomUUID() + (extension ? "." + extension : "");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicUrl = projectUrl ? projectUrl.replace(/\/$/, "") + "/storage/v1/object/public/media/" + objectPath : "";
  return { objectPath, publicUrl };
}

export async function createWatermarkedImageFile(file: File, qrCanvas: HTMLCanvasElement | null, settings: ImageWatermarkSettings) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("ساخت امضای تصویر در این مرورگر ممکن نشد.");
  context.drawImage(bitmap, 0, 0);

  const shortSide = Math.min(canvas.width, canvas.height);
  const diagonal = Math.hypot(canvas.width, canvas.height);
  const fontSize = Math.max(20, Math.min(96, Math.round(shortSide * 0.055)));
  if (settings.textEnabled !== false) {
  const watermarkText = settings.text?.trim() || "فرهنگ‌نما";
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(-Math.PI / 7);
  context.font = "700 " + fontSize + "px sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.direction = "rtl";
  context.fillStyle = settings.textColor;
  context.strokeStyle = settings.textOutlineColor;
  context.lineWidth = Math.max(1, fontSize * 0.035);
  context.shadowColor = "rgba(12, 30, 23, 0.32)";
  context.shadowBlur = Math.max(2, fontSize * 0.08);
  context.shadowOffsetY = Math.max(1, fontSize * 0.025);
  context.globalAlpha = settings.textOpacity / 100;
  for (let y = -diagonal; y <= diagonal; y += fontSize * 3.2) {
    for (let x = -diagonal; x <= diagonal; x += fontSize * 8.5) {
      context.globalAlpha = settings.textOpacity / 100 * 0.38;
      context.strokeText(watermarkText, x, y);
      context.globalAlpha = settings.textOpacity / 100;
      context.fillText(watermarkText, x, y);
    }
  }
  context.restore();
  }

  if (qrCanvas) {
  const qrRect = getWatermarkRect(canvas.width, canvas.height, settings.position, settings.sizePercent);
  const qrSize = qrRect.size;
  const qrCenterX = qrRect.x + qrSize / 2;
  const qrCenterY = qrRect.y + qrSize / 2;
  const qrTintCanvas = document.createElement("canvas");
  qrTintCanvas.width = qrCanvas.width;
  qrTintCanvas.height = qrCanvas.height;
  const qrTintContext = qrTintCanvas.getContext("2d");
  if (!qrTintContext) throw new Error("رنگ‌آمیزی کد امضای تصویر ممکن نشد.");
  qrTintContext.drawImage(qrCanvas, 0, 0);
  qrTintContext.globalCompositeOperation = "source-in";
  qrTintContext.fillStyle = settings.qrColor;
  qrTintContext.fillRect(0, 0, qrTintCanvas.width, qrTintCanvas.height);

  const padding = Math.max(6, qrSize * 0.035);
  if (settings.style === "transparent") {
    context.save();
    context.translate(qrCenterX, qrCenterY);
    context.rotate(-Math.PI / 12);
    context.beginPath();
    context.rect(-qrSize / 2 - padding, -qrSize / 2 - padding, qrSize + padding * 2, qrSize + padding * 2);
    context.clip();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(bitmap, 0, 0);
    context.restore();
  }
  context.save();
  context.translate(qrCenterX, qrCenterY);
  context.rotate(-Math.PI / 12);
  context.imageSmoothingEnabled = false;
  if (settings.style === "soft-background") {
    context.globalAlpha = settings.backgroundOpacity / 100;
    context.fillStyle = settings.backgroundColor;
    context.fillRect(-qrSize / 2 - padding, -qrSize / 2 - padding, qrSize + padding * 2, qrSize + padding * 2);
  }
  context.globalAlpha = settings.qrOpacity / 100;
  context.drawImage(qrTintCanvas, -qrSize / 2, -qrSize / 2, qrSize, qrSize);
  context.restore();
  }
  bitmap.close();
  const outputType = file.type === "image/avif" ? "image/png" : file.type;
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("ذخیرهٔ امضای تصویر ناموفق بود.")), outputType, 0.94);
  });
  const suffix = blob.type === "image/png" ? ".png" : blob.type === "image/webp" ? ".webp" : ".jpg";
  const name = file.name.replace(/\.[^.]+$/, "") + suffix;
  return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
}

export type MediaUploadControls = { pause: () => Promise<void>; resume: () => void; cancel: () => Promise<void> };

export async function uploadMediaFile(
  file: File,
  folder: "posts" | "music" | "avatars",
  onProgress: (percent: number) => void,
  options?: {
    target?: MediaUploadTarget | null;
    qrCanvas?: HTMLCanvasElement | null;
    watermarkEnabled?: boolean;
    watermarkSettings?: ImageWatermarkSettings;
    onUploadCreated?: (controls: MediaUploadControls) => void;
  },
) {
  if (!supabase) throw new Error("اتصال Supabase آماده نیست.");
  const client = supabase;
  if (file.size > maxBytes) throw new Error("حجم فایل از سقف ۱۵۰ مگابایت بیشتر است.");
  // Story attachments intentionally accept arbitrary MIME types. Unknown formats
  // are stored as application/octet-stream and presented as safe downloads.

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session) throw new Error("برای آپلود باید وارد حساب مدیر شوی.");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!projectUrl || !publishableKey) throw new Error("متغیرهای Supabase تنظیم نشده‌اند.");

  let target = options?.target || createMediaUploadTarget(file, folder);
  let uploadFile = file;
  if (folder === "posts" && file.type.startsWith("image/") && (options?.watermarkEnabled !== false || options?.watermarkSettings?.textEnabled)) {
    if (options?.watermarkEnabled !== false && !options?.qrCanvas) throw new Error("کد امضای تصویر آماده نیست.");
    uploadFile = await createWatermarkedImageFile(file, options?.watermarkEnabled === false ? null : options?.qrCanvas || null, options.watermarkSettings || {
      style: "soft-background",
      position: "center",
      sizePercent: 36,
      qrOpacity: 100,
      textOpacity: 20,
      backgroundOpacity: 90,
      qrColor: "#111713",
      backgroundColor: "#fffdf6",
      textColor: "#fffdf6",
      textOutlineColor: "#17231d",
      text: "فرهنگ‌نما",
      textEnabled: true,
    });
  }
  if (uploadFile.type !== file.type) {
    if (options?.target && target.objectPath.toLowerCase().endsWith(".avif") && uploadFile.type === "image/png") {
      target = {
        objectPath: target.objectPath.replace(/\.avif$/i, ".png"),
        publicUrl: target.publicUrl.replace(/\.avif$/i, ".png"),
      };
    } else if (!options?.target) {
      target = createMediaUploadTarget(uploadFile, folder);
    }
  }
  if (uploadFile.size > maxBytes) throw new Error("حجم عکس امضاشده از سقف ۱۵۰ مگابایت بیشتر است.");
  const objectPath = target.objectPath;
  const endpoint = projectUrl.replace(/\/$/, "") + "/storage/v1/upload/resumable";

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let cancelled = false;
    let paused = false;
    let prepared = false;
    const fail = (error: Error) => { if (!settled) { settled = true; reject(error); } };
    const finish = (url: string) => { if (!settled) { settled = true; resolve(url); } };
    const upload = new tus.Upload(uploadFile, {
      endpoint,
      retryDelays: [0, 1500, 3000, 6000, 12000],
      chunkSize: 6 * 1024 * 1024,
      headers: {
        authorization: "Bearer " + sessionData.session.access_token,
        apikey: publishableKey,
        "x-upsert": "true",
      },
      metadata: {
        bucketName: "media",
        objectName: objectPath,
        contentType: uploadFile.type || "application/octet-stream",
        cacheControl: "3600",
      },
      storeFingerprintForResuming: true,
      removeFingerprintOnSuccess: true,
      onError: (error) => { if (!cancelled) fail(error); },
      onProgress: (bytesSent, bytesTotal) => {
        onProgress(Math.round((bytesSent / bytesTotal) * 100));
      },
      onSuccess: () => finish(target.publicUrl),
    });

    options?.onUploadCreated?.({
      pause: async () => {
        paused = true;
        await upload.abort(false);
      },
      resume: () => {
        paused = false;
        if (prepared && !settled && !cancelled) upload.start();
      },
      cancel: async () => {
        cancelled = true;
        await upload.abort(true);
        fail(new Error("UPLOAD_CANCELLED"));
      },
    });

    // Reuse tus-js-client's persisted upload URL for this exact storage object.
    // This continues an interrupted transfer instead of restarting it from byte zero.
    void (async () => {
      try {
        if (tus.canStoreURLs) {
          try {
            const previousUploads = await upload.findPreviousUploads();
            const previous = previousUploads.find((entry) => entry.metadata?.objectName === objectPath);
            if (previous) upload.resumeFromPreviousUpload(previous);
          } catch {
            // Storage restrictions must not prevent a normal upload; resume is best-effort.
          }
        }
        prepared = true;
        if (!paused && !cancelled && !settled) upload.start();
      } catch (caught) {
        fail(caught instanceof Error ? caught : new Error("آماده‌سازی ادامهٔ آپلود ناموفق بود."));
      }
    })();
  });
}
