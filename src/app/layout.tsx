import type { Metadata } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { SkipToContent } from "@/components/skip-to-content";
import { SessionProvider } from "@/components/auth/session-provider";
import { ViewTransitionManager } from "@/components/view-transition-manager";
import "./globals.css";
import { BRAND_NAME } from "@/config/brand";

const spaceGrotesk = localFont({
  src: "../../public/fonts/space-grotesk-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-display",
  display: "swap",
});

const inter = localFont({
  src: "../../public/fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-body",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "../../public/fonts/jetbrains-mono-latin-wght-normal.woff2",
  weight: "100 800",
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${BRAND_NAME} - MySQL 8.4 Practice Platform`,
  description:
    "Write real MySQL queries against real datasets. Deterministic practice platform graded on hidden test suites.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Development serves public assets immediately after edits. Use its request
  // nonce there. Production HTML stays static and pins the built asset by hash.
  const development = process.env.NODE_ENV === "development";
  const nonce = development ? (await headers()).get("x-nonce") ?? undefined : undefined;
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} js`}
    >
      <head>
        {/* Apply the saved theme and entry pose before the browser paints the static page. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script
          src="/quro-entry.js"
          nonce={nonce}
          // Browsers conceal the nonce content attribute before React hydrates.
          suppressHydrationWarning={Boolean(nonce)}
          integrity={development ? undefined : process.env.QURO_ENTRY_INTEGRITY}
        />
      </head>
      <body className="antialiased font-sans bg-bg text-text selection:bg-accent selection:text-on-accent min-h-screen">
        <SessionProvider>
          <ViewTransitionManager />
          <SkipToContent />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
