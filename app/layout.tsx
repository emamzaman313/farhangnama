import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import { ThemeBoot } from "@/components/ThemeControl";
import { MusicDock } from "@/components/MusicDock";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";
import "./member-hub.css";
import "./admin/activity-center.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://farhangnama.vercel.app"),
  title: "فرهنگ‌نما | روایتِ کارهای خوب",
  description: "قصهٔ کارهای فرهنگی محله را زنده ببین، با هم گفت‌وگو کن و سهمی در ادامهٔ راه داشته باش.",
  applicationName: "فرهنگ‌نما",
  keywords: ["کار فرهنگی", "محله", "روایت", "همراهی", "فرهنگ‌نما"],
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icon-512.png", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "فرهنگ‌نما", statusBarStyle: "default" },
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
          <PwaRegister />
        </Providers>
      </body>
    </html>
  );
}
