import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "فرهنگ‌نما | روایتِ کارهای خوب", short_name: "فرهنگ‌نما",
    description: "روایت‌های فرهنگی، پروژه‌ها و گفت‌وگوی همراهان",
    start_url: "/", scope: "/", display: "standalone", orientation: "portrait-primary",
    lang: "fa", dir: "rtl", background_color: "#f3f0e7", theme_color: "#18594d",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
