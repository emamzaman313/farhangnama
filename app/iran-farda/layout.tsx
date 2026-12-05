import type { ReactNode } from "react";

export const metadata = {
  title: "ایرانِ فردا | فرهنگ‌نما",
  description: "این بخش از فرهنگ‌نما تا اطلاع بعدی موقتاً غیرفعال است.",
};

export default function IranFardaLockedLayout({
  children,
}: {
  children: ReactNode;
}) {
  void children;

  return (
    <main
      dir="rtl"
      lang="fa"
      style={{
        minHeight: "100svh",
        display: "grid",
        placeItems: "center",
        padding: "32px 20px",
        color: "#f4f1e8",
        background:
          "radial-gradient(ellipse at 50% 0%, rgba(19, 110, 102, .24), transparent 55%), #07131d",
        fontFamily: "var(--font-vazirmatn), Tahoma, sans-serif",
        textAlign: "center",
      }}
    >
      <section style={{ width: "min(100%, 560px)" }}>
        <div
          aria-hidden="true"
          style={{
            width: 64,
            height: 64,
            margin: "0 auto 22px",
            display: "grid",
            placeItems: "center",
            border: "1px solid rgba(216, 184, 111, .45)",
            borderRadius: 20,
            color: "#d8b86f",
            fontSize: 28,
          }}
        >
          ◈
        </div>
        <p
          style={{
            margin: "0 0 12px",
            color: "#d8b86f",
            fontSize: 13,
            letterSpacing: ".04em",
          }}
        >
          فرهنگ‌نما
        </p>
        <h1 style={{ margin: "0 0 14px", fontSize: "clamp(25px, 5vw, 36px)" }}>
          ایرانِ فردا فعلاً قفل است
        </h1>
        <p style={{ margin: 0, color: "#b9c5ca", lineHeight: 2 }}>
          این بخش تا اطلاع بعدی برای همهٔ کاربران غیرفعال شده است.
        </p>
      </section>
    </main>
  );
}
