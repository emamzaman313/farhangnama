import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { StoryPageClient } from "@/components/StoryPageClient";
import { createPublicServerClient } from "@/lib/public-supabase";
import type { CulturalPost } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };

const storyFields = "id,title,caption,category,location,media_type,media_url,media_parts,media_file_name,media_mime_type,thumbnail_url,created_at,comments(id,content,created_at,user_id,profiles(display_name,avatar_url)),post_reactions(user_id,reaction_type)";

const getStory = cache(async (id: string): Promise<CulturalPost | null> => {
  const client = createPublicServerClient();
  if (!client) return null;
  const { data, error } = await client.from("posts").select(storyFields).eq("id", id).eq("published", true).maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as CulturalPost & { post_reactions?: { user_id: string; reaction_type: "like" | "dislike" }[] };
  return {
    ...row,
    comments: [...(row.comments || [])].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    reaction_count: row.post_reactions?.filter((item) => item.reaction_type === "like").length || 0,
    dislike_count: row.post_reactions?.filter((item) => item.reaction_type === "dislike").length || 0,
    reaction_user_ids: row.post_reactions?.filter((item) => item.reaction_type === "like").map((item) => item.user_id) || [],
    reaction_user_types: row.post_reactions || [],
  };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const story = await getStory(id);
  if (!story) return { title: "روایت پیدا نشد | فرهنگ‌نما", robots: { index: false, follow: false } };
  const description = story.caption.trim().slice(0, 220) || `روایت فرهنگی «${story.title}» در فرهنگ‌نما`;
  const image = story.thumbnail_url || (story.media_type === "image" && (story.media_parts?.length || 0) <= 1 ? story.media_url : undefined);
  return {
    title: `${story.title} | فرهنگ‌نما`,
    description,
    alternates: { canonical: `/story/${story.id}` },
    openGraph: {
      type: "article", title: story.title, description, url: `/story/${story.id}`,
      publishedTime: story.created_at, section: story.category,
      images: image ? [{ url: image, alt: story.title }] : undefined,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title: story.title, description, images: image ? [image] : undefined },
  };
}

export default async function StoryPage({ params }: Props) {
  const { id } = await params;
  const story = await getStory(id);
  if (!story) notFound();

  const client = createPublicServerClient();
  const { data: relatedRows } = story.category && client
    ? await client.from("posts").select("id,title,category,location,media_type,media_url,media_parts,media_file_name,media_mime_type,thumbnail_url,created_at").eq("published", true).eq("category", story.category).neq("id", story.id).order("created_at", { ascending: false }).limit(3)
    : { data: [] };
  const related = (relatedRows || []) as unknown as RelatedStory[];
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Article", headline: story.title,
    description: story.caption.trim().slice(0, 400), datePublished: story.created_at,
    articleSection: story.category, image: story.thumbnail_url || (story.media_type === "image" ? story.media_url : undefined),
    mainEntityOfPage: `https://farhangnama.vercel.app/story/${story.id}`, publisher: { "@type": "Organization", name: "فرهنگ‌نما", url: "https://farhangnama.vercel.app" },
  };

  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <StoryPageClient story={story} related={related} />
  </>;
}

type RelatedStory = Pick<CulturalPost, "id" | "title" | "category" | "location" | "media_type" | "media_url" | "media_parts" | "media_file_name" | "media_mime_type" | "thumbnail_url" | "created_at">;
