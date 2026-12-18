import type { Metadata } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { Space_Grotesk } from "next/font/google";
import { SkipToContent } from "@/components/skip-to-content";
import { SessionProvider } from "@/components/auth/session-provider";
import { ViewTransitionManager } from "@/components/view-transition-manager";
import { validateSession, getSessionCookieName, SESSION_COOKIE_NAME, type SessionUser } from "@/server/auth/session";
import { googleSignInEnabled } from "@/server/auth/methods";
import "./globals.css";
import { BRAND_NAME } from "@/config/brand";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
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
  const cookieStore = await cookies();
  const themeCookie = cookieStore.get("quro_theme")?.value;
  const initialTheme =
    themeCookie === "light"
      ? "light"
      : themeCookie === "system"
        ? undefined
        : "dark";
  const sessionToken =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;

  let initialUser: SessionUser | null = null;
  if (sessionToken) {
    try {
      const session = await validateSession(sessionToken);
      initialUser = session?.user ?? null;
    } catch {
      initialUser = null;
    }
  }

  return (
    <html
      lang="en"
      data-theme={initialTheme}
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} js`}
    >
      <body className="antialiased font-sans bg-bg text-text selection:bg-accent selection:text-on-accent min-h-screen">
        <SessionProvider initialUser={initialUser} googleSignIn={googleSignInEnabled()}>
          <ViewTransitionManager />
          <SkipToContent />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
