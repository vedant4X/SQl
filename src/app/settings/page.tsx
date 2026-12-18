import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2";
import { ArrowLeft, Settings } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { GoogleButton } from "@/components/auth/google-button";
import { SettingsForm } from "@/components/settings/settings-form";
import { getAppPool } from "@/server/db";
import { getSessionCookieName, SESSION_COOKIE_NAME, validateSession } from "@/server/auth/session";
import { googleSignInEnabled } from "@/server/auth/methods";
import { getSupportedTimeZones, type ThemePreference } from "@/server/settings/validation";

export const metadata: Metadata = {
  title: `Account Settings - ${BRAND_NAME}`,
  description: "Manage your display name, time zone, theme, and practice preferences.",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await validateSession(token) : null;

  if (!session) {
    redirect("/login");
  }

  const pool = getAppPool();
  const googleEnabled = googleSignInEnabled();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT u.display_name, u.timezone, u.email, u.username, us.theme, us.practice_mode
     FROM users u
     LEFT JOIN user_settings us ON us.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [session.userId]
  );

  if (rows.length === 0) {
    redirect("/login");
  }

  const googleLinked = googleEnabled && (await pool.query<RowDataPacket[]>(
    "SELECT id FROM users WHERE id = ? AND google_subject IS NOT NULL", [session.userId]
  ))[0].length > 0;

  const row = rows[0];
  const rawTheme = row.theme;
  const theme: ThemePreference =
    rawTheme === "light" || rawTheme === "system" ? rawTheme : "dark";

  const timezones = getSupportedTimeZones();
  const { google } = await searchParams;

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[800px] w-full mx-auto px-4 sm:px-6 py-10 md:py-14">
        <div className="mb-8 pb-6 border-b border-border">
          <Link
            href="/dashboard"
            className="text-xs font-mono text-text-muted hover:text-accent-ink inline-flex items-center gap-1.5 focus-ring rounded mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-accent-ink mb-2">
            <Settings className="w-4 h-4" aria-hidden="true" />
            <span>Account Preferences</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-text">Settings</h1>
          <p className="text-sm text-text-muted mt-1">
            Update your profile name, time zone, appearance, and practice mode.
          </p>
        </div>

        <SettingsForm
          initialSettings={{
            display_name: row.display_name,
            timezone: row.timezone || "UTC",
            theme,
            practice_mode: Boolean(row.practice_mode),
          }}
          timezones={timezones}
          accountMeta={{
            email: row.email,
            username: row.username ?? null,
          }}
        />

        {googleEnabled && (
          <section aria-labelledby="google-account-heading" className="mt-6 max-w-md space-y-3 rounded-card border border-border bg-surface p-5">
            <h2 id="google-account-heading" className="font-semibold">Google sign-in</h2>
            {googleLinked ? (
              <p className="text-sm text-text-muted">Google account linked.</p>
            ) : (
              <>
                <p className="text-sm text-text-muted">Use the Google account with the same email address to keep your progress.</p>
                {google === "link-failed" && (
                  <p role="alert" className="text-sm text-accent-ink">Could not link this Google account. Check that its email matches your account and try again.</p>
                )}
                <GoogleButton action="link" />
              </>
            )}
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
