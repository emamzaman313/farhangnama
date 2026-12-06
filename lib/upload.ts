import * as tus from "tus-js-client";
import { getWatermarkRect, type ImageWatermarkSettings } from "@/lib/image-watermark";
import { supabase } from "@/lib/supabase";

const maxBytes = 150 * 1024 * 1024;

export type MediaUploadTarget = { objectPath: string; publicUrl: string };

export function createMediaUploadTarget(file: File, folder: "posts" | "music" | "avatars" | "cultural-showcase"): MediaUploadTarget {
  const originalExtension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : undefined;
  const extension = folder === "posts" && file.type.startsWith("image/")
    ? file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/avif" ? "png" : file.type === "image/jpeg" ? "jpg" : originalExtension
    : originalExtension;
  const objectPath = folder + "/" + crypto.randomUUID() + (extension ? "." + extension : "");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const bucket = folder === "cultural-showcase" ? "cultural-showcase" : "media";
  const publicUrl = projectUrl ? projectUrl.replace(/\/$/, "") + "/storage/v1/object/public/" + bucket + "/" + objectPath : "";
  return { objectPath, publicUrl };
}

/**
 * Read pixel dimensions from common image headers without decoding the image.
 * Supplying exact proportional resize dimensions lets the browser downsample
 * during decode instead of first allocating a full-resolution bitmap.
 */
async function readEncodedImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  const bytes = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  const length = bytes.byteLength;
  const u8 = (index: number) => index < length ? bytes.getUint8(index) : 0;

  // PNG
  if (length >= 24 && u8(0) === 0x89 && u8(1) === 0x50 && u8(2) === 0x4e && u8(3) === 0x47) {
    return { width: bytes.getUint32(16), height: bytes.getUint32(20) };
  }
  // GIF
  if (length >= 10 && u8(0) === 0x47 && u8(1) === 0x49 && u8(2) === 0x46) {
    return { width: u8(6) | (u8(7) << 8), height: u8(8) | (u8(9) << 8) };
  }
  // BMP
  if (length >= 26 && u8(0) === 0x42 && u8(1) === 0x4d) {
    return { width: Math.abs(bytes.getInt32(18, true)), height: Math.abs(bytes.getInt32(22, true)) };
  }
  // WebP extended header (VP8X)
  if (length >= 30 && u8(0) === 0x52 && u8(1) === 0x49 && u8(2) === 0x46 && u8(3) === 0x46 &&
      u8(12) === 0x56 && u8(13) === 0x50 && u8(14) === 0x38 && u8(15) === 0x58) {
    const width = 1 + u8(24) + (u8(25) << 8) + (u8(26) << 16);
    const height = 1 + u8(27) + (u8(28) << 8) + (u8(29) << 16);
    return { width, height };
  }
  // JPEG SOF markers
  if (length >= 4 && u8(0) === 0xff && u8(1) === 0xd8) {
    let offset = 2;
    while (offset + 9 < length) {
      if (u8(offset) !== 0xff) { offset += 1; continue; }
      while (u8(offset) === 0xff) offset += 1;
      const marker = u8(offset);
      offset += 1;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const segmentLength = (u8(offset) << 8) | u8(offset + 1);
      if (segmentLength < 2) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return {
          height: (u8(offset + 3) << 8) | u8(offset + 4),
          width: (u8(offset + 5) << 8) | u8(offset + 6),
        };
      }
      offset += segmentLength;
    }
  }
  return null;
}

/**
 * Create a watermarked image without allocating a full-resolution canvas.
 * Mobile browsers can run out of memory when several 12–50 MP photos are
 * decoded and copied into multiple RGBA canvases. Decode to a bounded bitmap
 * first, then release every graphics resource as soon as it is no longer used.
 */
export async function createWatermarkedImageFile(
  file: File,
  qrCanvas: HTMLCanvasElement | null,
  settings: ImageWatermarkSettings,
  maxDimension = 2560,
) {
  let bitmap: ImageBitmap | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let qrTintCanvas: HTMLCanvasElement | null = null;

  try {
    // Header dimensions allow proportional downsampling during decode for the
    // common camera formats, avoiding a huge full-resolution RGBA bitmap.
    const encodedDimensions = await readEncodedImageDimensions(file).catch(() => null);
    if (encodedDimensions && encodedDimensions.width > 0 && encodedDimensions.height > 0) {
      const scale = Math.min(1, maxDimension / Math.max(encodedDimensions.width, encodedDimensions.height));
      const targetWidth = Math.max(1, Math.round(encodedDimensions.width * scale));
      const targetHeight = Math.max(1, Math.round(encodedDimensions.height * scale));
      if (scale < 1) {
        try {
          bitmap = await createImageBitmap(file, {
            resizeWidth: targetWidth,
            resizeHeight: targetHeight,
            resizeQuality: "high",
          });
        } catch {
          bitmap = await createImageBitmap(file);
        }
      } else {
        bitmap = await createImageBitmap(file);
      }
    } else {
      bitmap = await createImageBitmap(file);
    }

    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("ساخت امضای تصویر در این مرورگر ممکن نشد.");
    context.drawImage(bitmap, 0, 0, width, height);
    // The canvas now owns the pixels; release the decoded source before overlays.
    bitmap.close();
    bitmap = null;

    const shortSide = Math.min(width, height);
    const diagonal = Math.hypot(width, height);
    const fontSize = Math.max(16, Math.min(96, Math.round(shortSide * 0.055)));
    if (settings.textEnabled !== false) {
      const watermarkText = settings.text?.trim() || "فرهنگ‌نما";
      context.save();
      context.translate(width / 2, height / 2);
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
      const qrRect = getWatermarkRect(width, height, settings.position, settings.sizePercent);
      const qrSize = qrRect.size;
      const qrCenterX = qrRect.x + qrSize / 2;
      const qrCenterY = qrRect.y + qrSize / 2;
      qrTintCanvas = document.createElement("canvas");
      qrTintCanvas.width = qrCanvas.width;
      qrTintCanvas.height = qrCanvas.height;
      const qrTintContext = qrTintCanvas.getContext("2d");
      if (!qrTintContext) throw new Error("رنگ‌آمیزی کد امضای تصویر ممکن نشد.");
      qrTintContext.drawImage(qrCanvas, 0, 0);
      qrTintContext.globalCompositeOperation = "source-in";
      qrTintContext.fillStyle = settings.qrColor;
      qrTintContext.fillRect(0, 0, qrTintCanvas.width, qrTintCanvas.height);

      const padding = Math.max(6, qrSize * 0.035);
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

    const outputType = file.type === "image/avif" ? "image/png" : file.type || "image/jpeg";
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas!.toBlob(
        (result) => result ? resolve(result) : reject(new Error("ذخیرهٔ امضای تصویر ناموفق بود.")),
        outputType,
        0.92,
      );
    });
    const suffix = blob.type === "image/png" ? ".png" : blob.type === "image/webp" ? ".webp" : ".jpg";
    const name = file.name.replace(/\.[^.]+$/, "") + suffix;
    return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
  } finally {
    bitmap?.close();
    if (qrTintCanvas) { qrTintCanvas.width = 0; qrTintCanvas.height = 0; }
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}
export type MediaUploadControls = { pause: () => Promise<void>; resume: () => void; cancel: () => Promise<void> };

export async function uploadMediaFile(
  file: File,
  folder: "posts" | "music" | "avatars" | "cultural-showcase",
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
  const storageUrl = projectUrl.replace(/^(https?:\/\/)([^.]+)\.supabase\.co\/?$/i, "$1$2.storage.supabase.co");
  const endpoint = storageUrl.replace(/\/$/, "") + "/storage/v1/upload/resumable";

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
        bucketName: folder === "cultural-showcase" ? "cultural-showcase" : "media",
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
