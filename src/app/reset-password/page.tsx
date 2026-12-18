import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ResetForm } from "@/components/auth/reset-form";
import { passwordSignInEnabled } from "@/server/auth/methods";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Set New Password - ${BRAND_NAME}`,
  description: "Enter your verification code and set a new password for Quro.",
};

export default function ResetPasswordPage() {
  if (!passwordSignInEnabled()) redirect("/login");

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="relative flex-1 flex items-center justify-center px-4 py-12 overflow-hidden">
        {/* Sun blob at 15-20% opacity (14.2) */}
        <div
          aria-hidden="true"
          className="absolute w-[500px] h-[500px] rounded-full pointer-events-none opacity-20 -z-10"
          style={{
            background:
              "radial-gradient(circle, rgb(var(--color-sun-rgb)) 0%, transparent 70%)",
          }}
        />

        <div className="w-full max-w-md rounded-card bg-surface border border-border p-8 shadow-xl">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold tracking-tight text-text">Set new password</h1>
            <p className="text-sm text-text-muted mt-1">
              Enter the 6-digit code sent to your email.
            </p>
          </div>

          <Suspense fallback={<div className="text-sm text-text-muted text-center py-4">Loading form...</div>}>
            <ResetForm />
          </Suspense>

          <div className="text-center mt-6 pt-6 border-t border-border text-sm text-text-muted">
            Remembered your password?{" "}
            <Link href="/login" className="text-accent-ink underline underline-offset-4 hover:opacity-80 focus-ring rounded">
              Sign in
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
