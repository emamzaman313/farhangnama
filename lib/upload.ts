import * as tus from "tus-js-client";
import { supabase } from "@/lib/supabase";

const maxBytes = 150 * 1024 * 1024;

export type MediaUploadTarget = { objectPath: string; publicUrl: string };

export function createMediaUploadTarget(file: File, folder: "posts" | "music" | "avatars"): MediaUploadTarget {
  const originalExtension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : undefined;
  const extension = folder === "posts" && file.type.startsWith("image/")
    ? file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/avif" ? "png" : "jpg"
    : originalExtension;
  const objectPath = folder + "/" + crypto.randomUUID() + (extension ? "." + extension : "");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicUrl = projectUrl ? projectUrl.replace(/\/$/, "") + "/storage/v1/object/public/media/" + objectPath : "";
  return { objectPath, publicUrl };
}

async function addImageSignature(file: File, qrCanvas: HTMLCanvasElement) {
  const bitmap = await createImageBitmap(file);
  const bandHeight = Math.max(150, Math.round(bitmap.width * 0.075));
  const qrSize = Math.min(bandHeight - 20, 130, Math.max(100, Math.round(bitmap.width * 0.16)));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height + bandHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("ساخت امضای تصویر در این مرورگر ممکن نشد.");
  context.fillStyle = "#f4f1e8";
  context.fillRect(0, 0, canvas.width, bandHeight);
  context.fillStyle = "#23523e";
  const textWidth = canvas.width - qrSize - 42;
  context.font = "700 " + Math.max(12, Math.min(30, Math.round(textWidth * 0.27))) + "px sans-serif";
  context.textAlign = "right";
  context.direction = "rtl";
  context.fillText("فرهنگ‌نما", canvas.width - qrSize - 28, Math.round(bandHeight * 0.5), textWidth);
  if (textWidth >= 180) {
    context.fillStyle = "#65766b";
    context.font = Math.max(11, Math.min(18, Math.round(bandHeight * 0.13))) + "px sans-serif";
    context.fillText("برای دیدن فرهنگ‌نما اسکن کنید", canvas.width - qrSize - 28, Math.round(bandHeight * 0.73), textWidth);
  }
  const qrX = canvas.width - qrSize - 12;
  context.fillStyle = "#ffffff";
  context.fillRect(qrX - 4, Math.round((bandHeight - qrSize) / 2) - 4, qrSize + 8, qrSize + 8);
  context.drawImage(qrCanvas, qrX, Math.round((bandHeight - qrSize) / 2), qrSize, qrSize);
  context.drawImage(bitmap, 0, bandHeight);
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
  options?: { target?: MediaUploadTarget | null; qrCanvas?: HTMLCanvasElement | null },
) {
  if (!supabase) throw new Error("اتصال Supabase آماده نیست.");
  const client = supabase;
  if (file.size > maxBytes) throw new Error("حجم فایل از سقف ۱۵۰ مگابایت بیشتر است.");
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

  const target = options?.target || createMediaUploadTarget(file, folder);
  let uploadFile = file;
  if (folder === "posts" && file.type.startsWith("image/")) {
    if (!options?.qrCanvas) throw new Error("کد امضای تصویر آماده نیست.");
    uploadFile = await addImageSignature(file, options.qrCanvas);
  }
  if (uploadFile.size > maxBytes) throw new Error("حجم عکس امضاشده از سقف ۱۵۰ مگابایت بیشتر است.");
  const objectPath = target.objectPath;
  const endpoint = projectUrl.replace(/\/$/, "") + "/storage/v1/upload/resumable";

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
