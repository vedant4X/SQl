"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemeMode = "light" | "dark" | "system";

function readCookieTheme(): ThemeMode | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("quro_theme="));
  if (!match) return null;
  const val = match.split("=")[1];
  if (val === "light" || val === "dark" || val === "system") return val;
  return null;
}

export function applyThemeMode(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  if (mode === "system") {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
  } else {
    document.documentElement.dataset.theme = mode;
  }
  document.documentElement.dataset.themeMode = mode;
  document.cookie = `quro_theme=${mode}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>("dark");

  useEffect(() => {
    const cookieMode = readCookieTheme();
    const docTheme = document.documentElement.dataset.theme;
    const initial: ThemeMode =
      cookieMode ?? (docTheme === "light" ? "light" : "dark");
    setMode(initial);
    document.documentElement.dataset.themeMode = initial;
    if (initial === "system") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
    }
  }, []);

  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      document.documentElement.dataset.theme = mq.matches ? "dark" : "light";
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [mode]);

  useEffect(() => {
    const onExternalThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: ThemeMode }>).detail;
      if (detail?.mode) {
        setMode(detail.mode);
      }
    };
    window.addEventListener("quro_theme_change", onExternalThemeChange);
    return () => window.removeEventListener("quro_theme_change", onExternalThemeChange);
  }, []);

  const selectMode = (next: ThemeMode) => {
    setMode(next);
    applyThemeMode(next);
    window.dispatchEvent(
      new CustomEvent("quro_theme_change", { detail: { mode: next } })
    );
  };

  const options: Array<{
    value: ThemeMode;
    label: string;
    Icon: typeof Sun;
  }> = [
    { value: "light", label: "Switch to light theme", Icon: Sun },
    { value: "dark", label: "Switch to dark theme", Icon: Moon },
    { value: "system", label: "Use system theme", Icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="inline-flex items-center p-0.5 rounded-full border border-line-ctl bg-surface-2"
    >
      {options.map(({ value, label, Icon }) => {
        const active = mode === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => selectMode(value)}
            aria-label={label}
            aria-pressed={active}
            title={label}
            className={`p-1.5 rounded-full transition-colors focus-ring ${
              active
                ? "bg-green text-on-green shadow-sm"
                : "text-muted hover:text-fg"
            }`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
