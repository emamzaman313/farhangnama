import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import { ThemeBoot } from "@/components/ThemeControl";
import { MusicDock } from "@/components/MusicDock";
import "./globals.css";

export const metadata: Metadata = {
  title: "فرهنگ‌نما | روایتِ کارهای خوب",
  description: "قصهٔ کارهای فرهنگی محله را زنده ببین، با هم گفت‌وگو کن و سهمی در ادامهٔ راه داشته باش.",
  applicationName: "فرهنگ‌نما",
  keywords: ["کار فرهنگی", "محله", "روایت", "همراهی", "فرهنگ‌نما"],
  openGraph: {
    title: "فرهنگ‌نما | روایتِ کارهای خوب",
    description: "هر کار فرهنگی، یک روایت برای فردا.",
    locale: "fa_IR",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fafaf7",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" data-theme="light" suppressHydrationWarning>
      <body>
        <ThemeBoot />
        <Providers>
          {children}
          <MusicDock />
        </Providers>
      </body>
    </html>
  );
}
