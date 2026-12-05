import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: `Sign In - ${BRAND_NAME}`,
  description: "Sign in to your Quro account to continue practicing MySQL queries.",
};

export default function LoginPage() {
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
            <h1 className="text-2xl font-bold tracking-tight text-text">Welcome back</h1>
            <p className="text-sm text-text-muted mt-1">
              Sign in with your email or username.
            </p>
          </div>

          <LoginForm />

          <div className="text-center mt-6 pt-6 border-t border-border text-sm text-text-muted">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="text-accent-ink underline underline-offset-4 hover:opacity-80 focus-ring rounded">
              Register
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
