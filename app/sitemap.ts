import type { MetadataRoute } from "next";
import { createPublicServerClient } from "@/lib/public-supabase";

const origin = "https://farhangnama.vercel.app";
const publicPages = ["", "/discover", "/about", "/organization", "/participation", "/dialogue", "/projects", "/polls", "/privacy", "/transparency"];
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = publicPages.map((path) => ({
    url: `${origin}${path || "/"}`,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1 : path === "/discover" ? 0.9 : 0.6,
  }));
  const client = createPublicServerClient();
  if (!client) return base;

  const stories = await client.from("posts").select("id,updated_at,created_at").eq("published", true).order("updated_at", { ascending: false }).limit(1000);

  const storyUrls = (stories.data || []).map((row) => ({ url: `${origin}/story/${row.id}`, lastModified: new Date(row.updated_at || row.created_at), changeFrequency: "monthly" as const, priority: 0.7 }));
  return [...base, ...storyUrls];
}
