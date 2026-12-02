import type { CulturalPost } from "@/lib/types";

export const demoPosts: CulturalPost[] = [
  {
    id: "sample-one",
    title: "چراغی برای قصه‌های محله",
    caption: "یک عصر ساده، یک جمع صمیمی و قصه‌هایی که هنوز در کوچه‌های قدیمی زنده‌اند.",
    category: "روایت محلی",
    location: "کرج · محلهٔ قدیمی",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1400&q=85",
    thumbnail_url: null,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    reaction_count: 36,
    demo: true,
  },
  {
    id: "sample-two",
    title: "یک دست، هزار لبخند",
    caption: "با همراهی همسایه‌ها، بسته‌های فرهنگی را آماده کردیم تا سهمی از امید به خانه‌ها برسد.",
    category: "همراهی محله",
    location: "کرج · گلشهر",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=1400&q=85",
    thumbnail_url: null,
    created_at: new Date(Date.now() - 172800000).toISOString(),
    reaction_count: 24,
    demo: true,
  },
  {
    id: "sample-three",
    title: "از کوچه تا کوچه",
    caption: "ردپای یک کار فرهنگی کوچک، وقتی دست‌به‌دست می‌شود، به یک خاطرهٔ مشترک تبدیل می‌شود.",
    category: "گزارش تصویری",
    location: "کرج · مهرشهر",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=1400&q=85",
    thumbnail_url: null,
    created_at: new Date(Date.now() - 259200000).toISOString(),
    reaction_count: 18,
    demo: true,
  },
];
