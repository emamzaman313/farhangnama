"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

type Theme = "light" | "dark" | "system";

function applyTheme(theme: Theme) {
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themeMode = theme;
}

export function ThemeBoot() {
  useEffect(() => {
    const saved = localStorage.getItem("farhangnama-theme") as Theme | null;
    const theme = saved === "light" || saved === "dark" || saved === "system" ? saved : "light";
    applyTheme(theme);
  }, []);
  return null;
}

export function ThemeControl() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const saved = localStorage.getItem("farhangnama-theme") as Theme | null;
    const current = saved === "light" || saved === "dark" || saved === "system" ? saved : "light";
    setTheme(current);
    applyTheme(current);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (theme === "system") applyTheme("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  const next: Theme = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const label = theme === "light" ? "حالت روشن" : theme === "dark" ? "حالت شب" : "هماهنگ با دستگاه";

  return (
    <button
      className="icon-button theme-control"
      type="button"
      aria-label={label + "، تغییر پوسته"}
      title={label}
      onClick={() => {
        setTheme(next);
        localStorage.setItem("farhangnama-theme", next);
        applyTheme(next);
      }}
    >
      <Icon size={18} strokeWidth={1.8} />
    </button>
  );
}
