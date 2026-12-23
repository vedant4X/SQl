import plugin from "tailwindcss/plugin";
import { blueprint, themeVariables } from "./src/config/tokens";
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
        /* Legacy palette aliases (mapped to Blueprint RGB channels) */
        graphite: "rgb(var(--color-graphite-rgb) / <alpha-value>)",
        cloud: "rgb(var(--color-cloud-rgb) / <alpha-value>)",
        sun: "rgb(var(--color-sun-rgb) / <alpha-value>)",

        /* Blueprint token palette */
        bg: "rgb(var(--bg-rgb) / <alpha-value>)",
        surface: "rgb(var(--surface-rgb) / <alpha-value>)",
        "surface-2": "rgb(var(--surface-2-rgb) / <alpha-value>)",
        "surface-raised": "rgb(var(--surface-2-rgb) / <alpha-value>)",
        line: "rgb(var(--line-rgb) / <alpha-value>)",
        "line-ctl": "rgb(var(--line-ctl-rgb) / <alpha-value>)",
        border: "rgb(var(--line-rgb) / <alpha-value>)",
        fg: "rgb(var(--fg-rgb) / <alpha-value>)",
        text: "rgb(var(--fg-rgb) / <alpha-value>)",
        muted: "rgb(var(--muted-rgb) / <alpha-value>)",
        "text-muted": "rgb(var(--muted-rgb) / <alpha-value>)",

        green: "rgb(var(--green-rgb) / <alpha-value>)",
        "green-deep": "rgb(var(--green-deep-rgb) / <alpha-value>)",
        "on-green": "rgb(var(--on-green-rgb) / <alpha-value>)",
        gold: "rgb(var(--gold-rgb) / <alpha-value>)",
        "gold-ink": "rgb(var(--gold-ink-rgb) / <alpha-value>)",
        "on-gold": "rgb(var(--on-gold-rgb) / <alpha-value>)",
        steel: "rgb(var(--steel-rgb) / <alpha-value>)",
        danger: "rgb(var(--danger-rgb) / <alpha-value>)",

        /* Semantic accent roles (teal primary) */
        accent: "rgb(var(--green-rgb) / <alpha-value>)",
        "accent-ink": "rgb(var(--green-rgb) / <alpha-value>)",
        "on-accent": "rgb(var(--on-green-rgb) / <alpha-value>)",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "ios-display": [
          "3.5rem",
          { lineHeight: "3.75rem", letterSpacing: "-0.02em", fontWeight: "700" },
        ],
        "ios-title": [
          "2.125rem",
          { lineHeight: "2.5625rem", letterSpacing: "-0.015em", fontWeight: "600" },
        ],
        "ios-headline": ["1.0625rem", { lineHeight: "1.375rem", fontWeight: "600" }],
        "ios-body": ["1.0625rem", { lineHeight: "1.5rem", fontWeight: "400" }],
        "ios-caption": ["0.8125rem", { lineHeight: "1.125rem", fontWeight: "400" }],
      },
      borderRadius: {
        card: "var(--radius)",
        glass: "var(--radius)",
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      const dark = themeVariables("dark");
      addBase({
        ":root": { ...blueprint, ...themeVariables("light") },
        "@media (prefers-color-scheme: dark)": { ':root:not([data-theme="light"])': dark },
        ':root[data-theme="dark"]': dark,
      });
    }),
  ],
};

export default config;
