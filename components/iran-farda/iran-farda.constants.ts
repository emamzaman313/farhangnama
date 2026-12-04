export const IDEA_CATEGORIES = [
  { value: "education", label: "آموزش و پرورش" },
  { value: "culture", label: "فرهنگ و هنر" },
  { value: "environment", label: "محیط‌زیست" },
  { value: "health", label: "سلامت" },
  { value: "transport", label: "حمل‌ونقل" },
  { value: "architecture", label: "معماری و شهرسازی" },
  { value: "tourism", label: "گردشگری" },
  { value: "science", label: "علم و پژوهش" },
  { value: "technology", label: "فناوری" },
  { value: "sports", label: "ورزش" },
  { value: "family", label: "خانواده" },
  { value: "public_services", label: "خدمات عمومی" },
  { value: "local_economy", label: "اقتصاد محلی" },
  { value: "other", label: "سایر موضوعات" },
] as const;

export const IRAN_PROVINCES = [
  "آذربایجان شرقی", "آذربایجان غربی", "اردبیل", "اصفهان", "البرز", "ایلام",
  "بوشهر", "تهران", "چهارمحال و بختیاری", "خراسان جنوبی", "خراسان رضوی",
  "خراسان شمالی", "خوزستان", "زنجان", "سمنان", "سیستان و بلوچستان",
  "فارس", "قزوین", "قم", "کردستان", "کرمان", "کرمانشاه", "کهگیلویه و بویراحمد",
  "گلستان", "گیلان", "لرستان", "مازندران", "مرکزی", "هرمزگان", "همدان", "یزد",
] as const;

export const IDEA_STATUS_LABELS: Record<string, string> = {
  draft: "پیش‌نویس",
  submitted: "در انتظار بازبینی",
  published: "منتشرشده",
  rejected: "نیازمند بازنگری",
  archived: "بایگانی‌شده",
};

export function categoryLabel(value: string) {
  return IDEA_CATEGORIES.find((item) => item.value === value)?.label || "سایر موضوعات";
}

export function normalizeIranFardaText(value: string) {
  return value.toLocaleLowerCase("fa-IR")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
