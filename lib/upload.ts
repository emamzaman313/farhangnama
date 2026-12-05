import * as tus from "tus-js-client";
import { getWatermarkRect, type ImageWatermarkSettings } from "@/lib/image-watermark";
import { supabase } from "@/lib/supabase";

const maxBytes = 49_000_000;

export type MediaUploadTarget = { objectPath: string; publicUrl: string };

export function createMediaUploadTarget(file: File, folder: "posts" | "music" | "avatars"): MediaUploadTarget {
  const originalExtension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : undefined;
  const extension = folder === "posts" && file.type.startsWith("image/")
    ? file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/avif" ? "avif" : "jpg"
    : originalExtension;
  const objectPath = folder + "/" + crypto.randomUUID() + (extension ? "." + extension : "");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicUrl = projectUrl ? projectUrl.replace(/\/$/, "") + "/storage/v1/object/public/media/" + objectPath : "";
  return { objectPath, publicUrl };
}

async function addImageSignature(file: File, qrCanvas: HTMLCanvasElement, settings: ImageWatermarkSettings) {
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
      context.strokeText("فرهنگ‌نما", x, y);
      context.globalAlpha = settings.textOpacity / 100;
      context.fillText("فرهنگ‌نما", x, y);
    }
  }
  context.restore();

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
  bitmap.close();
  const outputType = file.type === "image/avif" ? "image/png" : file.type;
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("ذخیرهٔ امضای تصویر ناموفق بود.")), outputType, 0.94);
  });
  const suffix = blob.type === "image/png" ? ".png" : blob.type === "image/webp" ? ".webp" : ".jpg";
  const name = file.name.replace(/\.[^.]+$/, "") + suffix;
  return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
}

export async function uploadMediaFile(
  file: File,
  folder: "posts" | "music" | "avatars",
  onProgress: (percent: number) => void,
  options?: {
    target?: MediaUploadTarget | null;
    qrCanvas?: HTMLCanvasElement | null;
    watermarkEnabled?: boolean;
    watermarkSettings?: ImageWatermarkSettings;
  },
) {
  if (!supabase) throw new Error("اتصال Supabase آماده نیست.");
  const client = supabase;
  if (file.size > maxBytes) throw new Error("برای این بخش، فایل تکی باید حداکثر ۴۹ مگابایت باشد.");
  const allowed =
    file.type.startsWith("image/") ||
    file.type.startsWith("video/") ||
    file.type.startsWith("audio/");
  if (!allowed) throw new Error("این نوع فایل پشتیبانی نمی‌شود.");

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session) throw new Error("برای آپلود باید وارد حساب مدیر شوی.");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!projectUrl || !publishableKey) throw new Error("متغیرهای Supabase تنظیم نشده‌اند.");

  let target = options?.target || createMediaUploadTarget(file, folder);
  let uploadFile = file;
  if (folder === "posts" && file.type.startsWith("image/") && options?.watermarkEnabled !== false) {
    if (!options?.qrCanvas) throw new Error("کد امضای تصویر آماده نیست.");
    uploadFile = await addImageSignature(file, options.qrCanvas, options.watermarkSettings || {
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
    });
  }
  if (uploadFile.type !== file.type) target = createMediaUploadTarget(uploadFile, folder);
  if (uploadFile.size > maxBytes) throw new Error("فایل آماده‌شده برای بارگذاری تکی باید حداکثر ۴۹ مگابایت باشد.");
  const objectPath = target.objectPath;
  const projectRef = new URL(projectUrl).hostname.split(".")[0];
  const endpoint = "https://" + projectRef + ".storage.supabase.co/storage/v1/upload/resumable";

  return new Promise<string>((resolve, reject) => {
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
      onError: (error) => reject(error),
      onProgress: (bytesSent, bytesTotal) => {
        onProgress(Math.round((bytesSent / bytesTotal) * 100));
      },
      onSuccess: () => {
        resolve(target.publicUrl);
      },
    });
    upload.start();
  });
}


function normalizeMediaUploadError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const normalized = message.toLowerCase();

  if (
    /quotaexceeded|quota exceeded|not enough memory|insufficient memory|out of memory|no space left|not enough storage|insufficient storage|memory allocation/.test(normalized)
  ) {
    return new Error("مرورگر برای آماده‌سازی فایل حافظهٔ موقت کافی ندارد. پیش‌نمایش ویدئو را سبک‌تر کرده‌ایم؛ برنامه‌های سنگین و زبانه‌های اضافی را ببند و دوباره تلاش کن. فایل اصلی حذف نمی‌شود.");
  }
  if (/413|payload too large|entity too large|file size limit/.test(normalized)) {
    return new Error("یکی از بخش‌های فایل از سقف مجاز فضای ذخیره‌سازی بزرگ‌تر است. دوباره تلاش کن؛ فایل به قطعات کوچک‌تر تقسیم می‌شود.");
  }
  if (/401|403|unauthorized|forbidden/.test(normalized)) {
    return new Error("اجازهٔ بارگذاری فایل تأیید نشد. یک‌بار از حساب مدیر خارج شو و دوباره وارد شو.");
  }
  return error instanceof Error ? error : new Error(message || "بارگذاری رسانه انجام نشد.");
}

const storyPartBytes = 49_000_000;

export type UploadedMediaPart = { path: string; size: number; index: number };
export type MultipartMediaUpload = {
  parts: UploadedMediaPart[];
  size: number;
  mimeType: string;
  fileName: string;
};

export function createMediaUploadId() {
  return crypto.randomUUID();
}

async function uploadTusPart(
  file: File,
  objectPath: string,
  projectUrl: string,
  publishableKey: string,
  accessToken: string,
  onProgress: (sent: number) => void,
) {
  const projectRef = new URL(projectUrl).hostname.split(".")[0];
  const endpoint = "https://" + projectRef + ".storage.supabase.co/storage/v1/upload/resumable";

  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint,
      retryDelays: [0, 1500, 3000, 6000, 12000],
      chunkSize: 6 * 1024 * 1024,
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      headers: {
        authorization: "Bearer " + accessToken,
        apikey: publishableKey,
        "x-upsert": "true",
      },
      metadata: {
        bucketName: "media",
        objectName: objectPath,
        contentType: "application/octet-stream",
        cacheControl: "3600",
      },
      onError: (error) => reject(normalizeMediaUploadError(error)),
      onProgress: (sent) => onProgress(sent),
      onSuccess: () => resolve(),
    });

    void upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads.length) upload.resumeFromPreviousUpload(previousUploads[0]);
      upload.start();
    }).catch(() => {
      // Some mobile browsers block or exhaust local URL storage. A fresh TUS
      // session still supports chunked transfer and automatic network retries.
      try {
        upload.start();
      } catch (error) {
        reject(normalizeMediaUploadError(error));
      }
    });
  });
}

/**
 * Stores a story's original bytes as independent objects below the Free-plan
 * per-file limit. The read route presents these objects as one ranged file.
 */
export async function uploadMediaFileParts(
  file: File,
  uploadId: string,
  onProgress: (percent: number, currentPart: number, totalParts: number) => void,
  options?: {
    qrCanvas?: HTMLCanvasElement | null;
    watermarkEnabled?: boolean;
    watermarkSettings?: ImageWatermarkSettings;
  },
): Promise<MultipartMediaUpload> {
  if (!supabase) throw new Error("اتصال Supabase آماده نیست.");
  if (!file.size) throw new Error("فایل انتخاب‌شده خالی است.");

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session) throw new Error("برای آپلود باید وارد حساب مدیر شوی.");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!projectUrl || !publishableKey) throw new Error("متغیرهای Supabase تنظیم نشده‌اند.");

  let uploadFile = file;
  if (["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) && options?.watermarkEnabled !== false) {
    if (!options?.qrCanvas) throw new Error("کد امضای تصویر آماده نیست.");
    uploadFile = await addImageSignature(file, options.qrCanvas, options.watermarkSettings || {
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
    });
  }

  const totalParts = Math.ceil(uploadFile.size / storyPartBytes);
  const parts: UploadedMediaPart[] = [];
  let completedBytes = 0;

  for (let index = 0; index < totalParts; index += 1) {
    const start = index * storyPartBytes;
    const end = Math.min(uploadFile.size, start + storyPartBytes);
    const partSize = end - start;
    // Keep small uploads as the original File object. Creating an extra
    // File wrapper for a single segment can trigger avoidable memory pressure
    // in mobile browsers, especially for video files.
    const partFile = totalParts === 1
      ? uploadFile
      : new File(
          [uploadFile.slice(start, end)],
          "part-" + String(index + 1).padStart(4, "0") + ".bin",
          { type: "application/octet-stream", lastModified: file.lastModified },
        );
    const path = "posts/" + uploadId + "/part-" + String(index + 1).padStart(4, "0") + ".bin";

    await uploadTusPart(partFile, path, projectUrl, publishableKey, sessionData.session.access_token, (sent) => {
      const currentBytes = completedBytes + Math.min(sent, partSize);
      onProgress(Math.min(100, Math.round((currentBytes / uploadFile.size) * 100)), index + 1, totalParts);
    });

    completedBytes += partSize;
    parts.push({ path, size: partSize, index });
    onProgress(Math.min(100, Math.round((completedBytes / uploadFile.size) * 100)), index + 1, totalParts);
  }

  return {
    parts,
    size: uploadFile.size,
    mimeType: uploadFile.type || file.type || "application/octet-stream",
    fileName: uploadFile.name,
  };
}
