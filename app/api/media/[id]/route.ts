import { createClient } from "@supabase/supabase-js";

type StoredPart = { path: string; size: number; index?: number };
type MediaRow = {
  media_parts: StoredPart[];
  media_size: number | string | null;
  media_mime_type: string | null;
  media_file_name: string | null;
};

type ByteRange = { start: number; end: number };

const inlineMimeTypes = new Set([
  "image/jpeg", "image/png", "image/webp", "image/avif", "image/gif",
  "video/mp4", "video/webm", "video/quicktime",
  "audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/wav",
]);

function parseRange(value: string | null, total: number): ByteRange | null | false {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim());
  if (!match) return false;

  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return false;
    return { start: Math.max(0, total - suffixLength), end: total - 1 };
  }

  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : total - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(requestedEnd) || start < 0 || start >= total || requestedEnd < start) return false;
  return { start, end: Math.min(requestedEnd, total - 1) };
}

async function loadPublishedMedia(id: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  const client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await client
    .from("posts")
    .select("media_parts,media_size,media_mime_type,media_file_name")
    .eq("id", id)
    .eq("published", true)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as unknown as MediaRow;
  const total = Number(row.media_size);
  if (!Number.isSafeInteger(total) || total <= 0 || !Array.isArray(row.media_parts) || !row.media_parts.length) return null;

  const parts = [...row.media_parts].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  if (parts.some((part) => !part.path.startsWith("posts/" + id + "/") || !Number.isSafeInteger(part.size) || part.size <= 0)) return null;
  if (parts.reduce((sum, part) => sum + part.size, 0) !== total) return null;

  return { row, parts, total, client };
}

function mediaHeaders(row: MediaRow, total: number, download: boolean, range?: ByteRange) {
  const declaredMime = (row.media_mime_type || "").split(";")[0].trim().toLowerCase();
  const previewable = inlineMimeTypes.has(declaredMime);
  const contentType = previewable ? declaredMime : "application/octet-stream";
  const safeName = (row.media_file_name || "farhangnama-file").replace(/[\r\n"\\]/g, "_");
  const encodedName = encodeURIComponent(safeName).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
    "Content-Disposition": (download || !previewable ? "attachment" : "inline") + "; filename*=UTF-8''" + encodedName,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=3600",
  });
  if (range) {
    headers.set("Content-Length", String(range.end - range.start + 1));
    headers.set("Content-Range", "bytes " + range.start + "-" + range.end + "/" + total);
  } else {
    headers.set("Content-Length", String(total));
  }
  return headers;
}

async function handle(request: Request, id: string, headOnly = false) {
  const media = await loadPublishedMedia(id);
  if (!media) return new Response("Not found", { status: 404 });

  const range = parseRange(request.headers.get("range"), media.total);
  if (range === false) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + media.total, "Accept-Ranges": "bytes" },
    });
  }

  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  const headers = mediaHeaders(media.row, media.total, download, range || undefined);
  if (headOnly) return new Response(null, { status: range ? 206 : 200, headers });

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let offset = 0;
        for (const part of media.parts) {
          const partStart = offset;
          const partEnd = offset + part.size - 1;
          offset += part.size;

          const localStart = range ? Math.max(0, range.start - partStart) : 0;
          const localEnd = range ? Math.min(part.size - 1, range.end - partStart) : part.size - 1;
          if (localEnd < localStart) continue;

          const publicUrl = media.client.storage.from("media").getPublicUrl(part.path).data.publicUrl;
          const response = await fetch(publicUrl, {
            headers: range ? { Range: "bytes=" + localStart + "-" + localEnd } : undefined,
            cache: "force-cache",
          });
          if (!response.ok) throw new Error("A stored media segment could not be read.");

          if (range && response.status !== 206) {
            const fullPart = new Uint8Array(await response.arrayBuffer());
            controller.enqueue(fullPart.slice(localStart, localEnd + 1));
            continue;
          }

          if (!response.body) {
            controller.enqueue(new Uint8Array(await response.arrayBuffer()));
            continue;
          }
          const reader = response.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
          }
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });

  return new Response(body, {
    status: range ? 206 : 200,
    headers,
  });
}

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return handle(request, id);
}

export async function HEAD(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return handle(request, id, true);
}
