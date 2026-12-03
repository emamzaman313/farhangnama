import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/profile", "/chat", "/support", "/login"] }],
    sitemap: "https://farhangnama.vercel.app/sitemap.xml",
    host: "https://farhangnama.vercel.app",
  };
}
