export const BANK_CARD_OPTIONS = [
  { label: "بانک ملت", theme: "ruby" },
  { label: "بلوبانک", theme: "blu" },
  { label: "بانک ملی ایران", theme: "teal" },
  { label: "بانک سپه", theme: "navy" },
  { label: "بانک کشاورزی", theme: "forest" },
  { label: "بانک مسکن", theme: "sand" },
  { label: "بانک صنعت و معدن", theme: "steel" },
  { label: "بانک توسعه صادرات ایران", theme: "blue" },
  { label: "پست بانک ایران", theme: "indigo" },
  { label: "بانک توسعه تعاون", theme: "green" },
  { label: "بانک صادرات ایران", theme: "cobalt" },
  { label: "بانک رفاه کارگران", theme: "olive" },
  { label: "بانک تجارت", theme: "azure" },
  { label: "بانک سینا", theme: "purple" },
  { label: "بانک کارآفرین", theme: "amber" },
  { label: "بانک سامان", theme: "cyan" },
  { label: "بانک اقتصاد نوین", theme: "sky" },
  { label: "بانک پارسیان", theme: "violet" },
  { label: "بانک پاسارگاد", theme: "burgundy" },
  { label: "بانک سرمایه", theme: "slate" },
  { label: "بانک شهر", theme: "plum" },
  { label: "بانک دی", theme: "rose" },
  { label: "بانک گردشگری", theme: "turquoise" },
  { label: "بانک ایران زمین", theme: "deepblue" },
  { label: "بانک خاورمیانه", theme: "graphite" },
  { label: "بانک قرض‌الحسنه مهر ایران", theme: "emerald" },
  { label: "بانک قرض‌الحسنه رسالت", theme: "jade" },
] as const;

export function getBankCardTheme(bankName?: string | null) {
  const normalize = (value: string) => value.replace(/[\u200c\s]/g, "").replace(/ي/g, "ی").replace(/ك/g, "ک");
  const target = normalize(bankName || "");
  return BANK_CARD_OPTIONS.find((bank) => normalize(bank.label) === target)?.theme || "ruby";
}

export type BankCardAsset = { imageUrl: string; fit: "contain" | "cover"; numberOnFront: boolean; imageCredit: string };
const BANK_CARD_ASSETS: Record<string, BankCardAsset> = {
  "بانک ملی ایران": { imageUrl: "https://payju.ir/sites/default/files/user/65407/bnkhmly21.jpg", fit: "cover", numberOnFront: true, imageCredit: "نمونهٔ ملی‌کارت؛ تصویر مرجع عمومی" },
  "بلوبانک": { imageUrl: "https://pbs.twimg.com/media/Ex5BgZBW8AcJVOQ.jpg", fit: "contain", numberOnFront: false, imageCredit: "نمونهٔ کارت فیزیکی بلو؛ نمای روی کارت" },
  "بانک ملت": { imageUrl: "https://golchinsmartmedia.com/wp-content/uploads/2021/08/IMG_4685.jpg", fit: "contain", numberOnFront: true, imageCredit: "نمونهٔ کارت طرح‌دار بانک ملت" }
};
export function getBankCardAsset(bankName?: string | null): BankCardAsset | null { return BANK_CARD_ASSETS[bankName || ""] || null; }
