import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        graphite: "rgb(var(--color-graphite-rgb) / <alpha-value>)",
        cloud: "rgb(var(--color-cloud-rgb) / <alpha-value>)",
        sun: "rgb(var(--color-sun-rgb) / <alpha-value>)",
        bg: "rgb(var(--bg) / <alpha-value>)",
        surface: "rgb(var(--surface))",
        "surface-raised": "rgb(var(--surface-raised))",
        border: "rgb(var(--border))",
        text: "rgb(var(--text) / <alpha-value>)",
        "text-muted": "rgb(var(--text-muted))",
        accent: "rgb(var(--accent) / <alpha-value>)",
        "accent-ink": "rgb(var(--accent-ink) / <alpha-value>)",
        "on-accent": "rgb(var(--on-accent) / <alpha-value>)",
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"SF Pro Display"',
          "var(--font-inter)",
          "system-ui",
          "sans-serif",
        ],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
      fontSize: {
        "ios-display": ["3.5rem", { lineHeight: "3.75rem", letterSpacing: "-0.02em", fontWeight: "700" }],
        "ios-title": ["2.125rem", { lineHeight: "2.5625rem", letterSpacing: "-0.015em", fontWeight: "600" }],
        "ios-headline": ["1.0625rem", { lineHeight: "1.375rem", fontWeight: "600" }],
        "ios-body": ["1.0625rem", { lineHeight: "1.5rem", fontWeight: "400" }],
        "ios-caption": ["0.8125rem", { lineHeight: "1.125rem", fontWeight: "400" }],
      },
      borderRadius: {
        card: "16px",
        glass: "18px",
      },
    },
  },
  plugins: [],
};

export default config;
