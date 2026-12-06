// Stay below the configured 150 MiB Storage object limit. Most videos now upload
// directly without loading FFmpeg or duplicating the full file in WASM memory.
export const STORY_PART_BYTES = 145 * 1024 * 1024;

export type StoryMediaKind = "image" | "video" | "audio" | "file";
export type StoryMediaPart = {
  url: string;
  filename: string;
  mime_type: string;
  size: number;
  index: number;
  total: number;
};

const mimeByExtension: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif", svg: "image/svg+xml", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff", heic: "image/heic", heif: "image/heif",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska", avi: "video/x-msvideo", mpg: "video/mpeg", mpeg: "video/mpeg", m1v: "video/mpeg", m2v: "video/mpeg", m2ts: "video/mp2t", mts: "video/mp2t", ts: "video/mp2t", vob: "video/dvd", wmv: "video/x-ms-wmv", asf: "video/x-ms-asf", flv: "video/x-flv", f4v: "video/x-f4v", ogv: "video/ogg", "3g2": "video/3gpp2", mxf: "application/mxf", dv: "video/x-dv", divx: "video/divx", rm: "application/vnd.rn-realmedia", rmvb: "application/vnd.rn-realmedia-vbr",
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/opus", flac: "audio/flac", wma: "audio/x-ms-wma", aiff: "audio/aiff", aif: "audio/aiff", amr: "audio/amr", au: "audio/basic", mid: "audio/midi", midi: "audio/midi", mka: "audio/x-matroska",
  pdf: "application/pdf", txt: "text/plain", md: "text/markdown", rtf: "application/rtf", csv: "text/csv", tsv: "text/tab-separated-values", json: "application/json", jsonl: "application/jsonl", xml: "application/xml", yaml: "application/yaml", yml: "application/yaml", zip: "application/zip", rar: "application/vnd.rar", "7z": "application/x-7z-compressed", tar: "application/x-tar", gz: "application/gzip", bz2: "application/x-bzip2", xz: "application/x-xz", zst: "application/zstd", lz: "application/x-lzip", iso: "application/x-iso9660-image", dmg: "application/x-apple-diskimage", exe: "application/vnd.microsoft.portable-executable", msi: "application/x-msi", apk: "application/vnd.android.package-archive", epub: "application/epub+zip", mobi: "application/x-mobipocket-ebook",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", odt: "application/vnd.oasis.opendocument.text", ods: "application/vnd.oasis.opendocument.spreadsheet", odp: "application/vnd.oasis.opendocument.presentation", pages: "application/vnd.apple.pages", numbers: "application/vnd.apple.numbers", key: "application/vnd.apple.keynote", psd: "image/vnd.adobe.photoshop", ai: "application/illustrator", eps: "application/postscript",
};

export function getStoryMimeType(file: File) {
  if (file.type && file.type !== "application/octet-stream") return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  return mimeByExtension[extension] || "application/octet-stream";
}

export function getStoryMediaKind(file: File): StoryMediaKind {
  const mime = getStoryMimeType(file);
  if (mime.startsWith("image/")) return /image\/(heic|heif|tiff)/i.test(mime) ? "file" : "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "file";
}

function splitRawFile(file: File): File[] {
  const total = Math.ceil(file.size / STORY_PART_BYTES);
  return Array.from({ length: total }, (_, index) => {
    const start = index * STORY_PART_BYTES;
    const end = Math.min(file.size, start + STORY_PART_BYTES);
    const suffix = String(index + 1).padStart(4, "0");
    return new File([file.slice(start, end)], file.name + ".part-" + suffix, {
      type: "application/octet-stream",
      lastModified: file.lastModified,
    });
  });
}

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      URL.revokeObjectURL(url);
      if (Number.isFinite(duration) && duration > 0) resolve(duration);
      else reject(new Error("مدت ویدیو قابل تشخیص نیست."));
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("مرورگر نمی‌تواند مشخصات این ویدیو را بخواند."));
    };
    video.src = url;
  });
}

type FFmpegModule = typeof import("@ffmpeg/ffmpeg");
type FFmpegInstance = InstanceType<FFmpegModule["FFmpeg"]>;
let ffmpegInstancePromise: Promise<FFmpegInstance> | null = null;

async function getFFmpegInstance(): Promise<FFmpegInstance> {
  if (!ffmpegInstancePromise) {
    ffmpegInstancePromise = (async () => {
      const moduleUrl = "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm/index.js";
      const ffmpegModule = await import(/* webpackIgnore: true */ moduleUrl) as FFmpegModule;
      const ffmpeg = new ffmpegModule.FFmpeg();
      const toBlobURL = async (url: string, mimeType: string) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error("دریافت موتور پردازش رسانه ناموفق بود.");
        return URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: mimeType }));
      };
      const coreBase = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd";
      await ffmpeg.load({
        coreURL: await toBlobURL(coreBase + "/ffmpeg-core.js", "text/javascript"),
        wasmURL: await toBlobURL(coreBase + "/ffmpeg-core.wasm", "application/wasm"),
      });
      return ffmpeg;
    })().catch((error) => {
      ffmpegInstancePromise = null;
      throw error;
    });
  }
  return ffmpegInstancePromise;
}

async function splitVideoIntoPlayableParts(file: File, onProgress?: (percent: number) => void): Promise<File[]> {
  const ffmpeg = await getFFmpegInstance();
  const prefix = "story-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
  const inputName = prefix + "-input." + extension;
  const outputPattern = prefix + "-part-%04d.mp4";
  let duration = 0;
  const onLog = ({ message }: { message: string }) => {
    const match = message.match(/Duration:\\s*(\\d+):(\\d+):(\\d+(?:\\.\\d+)?)/);
    if (match) duration = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  };
  ffmpeg.on("log", onLog);
  try {
    await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
    // Inspect with FFmpeg first; this supports containers that the browser cannot preview.
    await ffmpeg.exec(["-i", inputName]);
    if (!duration) duration = await readVideoDuration(file);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("مدت ویدیو قابل تشخیص نیست.");

    let segmentSeconds = Math.max(1, duration * (STORY_PART_BYTES * 0.82 / file.size));
    let result: File[] = [];
    for (let attempt = 0; attempt < 7; attempt += 1) {
      const entries = await ffmpeg.listDir("/");
      await Promise.all(entries.filter((entry) => entry.name.startsWith(prefix + "-part-")).map((entry) => ffmpeg.deleteFile(entry.name)));
      const code = await ffmpeg.exec([
        "-i", inputName,
        "-map", "0:v:0?",
        "-map", "0:a:0?",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "21",
        "-c:a", "aac",
        "-b:a", "160k",
        "-force_key_frames", "expr:gte(t,n_forced*" + segmentSeconds.toFixed(3) + ")",
        "-f", "segment",
        "-segment_time", segmentSeconds.toFixed(3),
        "-reset_timestamps", "1",
        "-segment_format", "mp4",
        "-segment_format_options", "movflags=+faststart",
        outputPattern,
      ]);
      if (code !== 0) throw new Error("تبدیل ویدیو به بخش‌های مستقل قابل پخش ناموفق بود.");
      const outputs = (await ffmpeg.listDir("/"))
        .filter((entry) => entry.name.startsWith(prefix + "-part-") && entry.name.endsWith(".mp4"))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      if (!outputs.length) throw new Error("هیچ بخش قابل پخشی از ویدیو ساخته نشد.");
      result = [];
      let largest = 0;
      for (let index = 0; index < outputs.length; index += 1) {
        const data = await ffmpeg.readFile(outputs[index].name);
        const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
        largest = Math.max(largest, bytes.byteLength);
        const outputBuffer = new Uint8Array(bytes.byteLength);
        outputBuffer.set(bytes);
        result.push(new File([outputBuffer.buffer], file.name.replace(/\\.[^.]+$/, "") + "-part-" + String(index + 1).padStart(3, "0") + ".mp4", {
          type: "video/mp4",
          lastModified: file.lastModified,
        }));
      }
      onProgress?.(Math.min(95, 10 + attempt * 12 + Math.round((1 - largest / STORY_PART_BYTES) * 5)));
      if (largest <= STORY_PART_BYTES) break;
      result = [];
      segmentSeconds *= Math.max(0.35, (STORY_PART_BYTES / largest) * 0.88);
    }
    if (!result.length || result.some((part) => part.size > STORY_PART_BYTES)) {
      throw new Error("این ویدیو با حفظ محدودیت ۴۹ مگابایت قابل قطعه‌بندی مطمئن نیست؛ فایل را با کیفیت یا حجم کمتر خروجی بگیر.");
    }
    onProgress?.(100);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("۴۹ مگابایت") || message.includes("ویدیو") || message.includes("مدت")) throw error;
    throw new Error("آماده‌سازی ویدیو انجام نشد. مرورگر یا اتصال اینترنت امکان پردازش این قالب را فراهم نکرد.");
  } finally {
    ffmpeg.off("log", onLog);
    try {
      const entries = await ffmpeg.listDir("/");
      await Promise.all(entries.filter((entry) => entry.name === inputName || entry.name.startsWith(prefix + "-part-")).map((entry) => ffmpeg.deleteFile(entry.name)));
    } catch {
      // The next segmentation run uses a unique file prefix and remains isolated.
    }
  }
}

export async function prepareStoryMediaParts(file: File, onProgress?: (percent: number) => void): Promise<File[]> {
  if (file.size <= STORY_PART_BYTES) return [file];
  if (getStoryMediaKind(file) === "video") return splitVideoIntoPlayableParts(file, onProgress);
  return splitRawFile(file);
}
