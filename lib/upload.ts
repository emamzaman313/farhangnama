import * as tus from "tus-js-client";
import { supabase } from "@/lib/supabase";

const maxBytes = 150 * 1024 * 1024;

export async function uploadMediaFile(
  file: File,
  folder: "posts" | "music" | "avatars",
  onProgress: (percent: number) => void,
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

  const extension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : undefined;
  const objectPath = folder + "/" + crypto.randomUUID() + (extension ? "." + extension : "");
  const endpoint = projectUrl.replace(/\/$/, "") + "/storage/v1/upload/resumable";

  return new Promise<string>((resolve, reject) => {
    const upload = new tus.Upload(file, {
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
        contentType: file.type || "application/octet-stream",
        cacheControl: "3600",
      },
      onError: (error) => reject(error),
      onProgress: (bytesSent, bytesTotal) => {
        onProgress(Math.round((bytesSent / bytesTotal) * 100));
      },
      onSuccess: () => {
        const { data } = client.storage.from("media").getPublicUrl(objectPath);
        resolve(data.publicUrl);
      },
    });
    upload.start();
  });
}
