import type { Metadata } from "next";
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
  description: "Write real MySQL queries against real datasets. Practice SQL Until It Clicks.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${ibmPlexSans.variable} ${jetbrainsMono.variable} js`}
    >
      <body className="antialiased font-sans bg-bg text-text selection:bg-accent selection:text-on-accent">
        {children}
      </body>
    </html>
  );
}
