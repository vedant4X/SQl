import type { Metadata } from "next";
import { cookies } from "next/headers";
import { IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { BRAND_NAME } from "@/config/brand";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${BRAND_NAME} - MySQL 8 Practice Platform`,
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
  const initialTheme = themeCookie === "light" ? "light" : "dark";

  return (
    <html
      lang="en"
      data-theme={initialTheme}
      className={`${ibmPlexSans.variable} ${jetbrainsMono.variable} js`}
    >
      <body className="antialiased font-sans bg-bg text-text selection:bg-accent selection:text-on-accent min-h-screen">
        {children}
      </body>
    </html>
  );
}
