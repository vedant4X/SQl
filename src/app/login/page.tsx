import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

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

          <form className="space-y-4">
            <div>
              <label htmlFor="identifier" className="block text-xs font-mono text-text-muted mb-1.5 uppercase">
                Email or Username
              </label>
              <input
                id="identifier"
                type="text"
                required
                className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted/50 focus-ring"
                placeholder="you@example.com or username"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="text-xs font-mono text-text-muted uppercase">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-text-muted hover:text-accent focus-ring rounded"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                required
                className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted/50 focus-ring"
                placeholder="••••••••••••"
              />
            </div>

            <button
              type="submit"
              className="btn-sweep w-full py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring mt-6 shadow-md"
            >
              Sign In
            </button>
          </form>

          <div className="text-center mt-6 pt-6 border-t border-border text-sm text-text-muted">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="text-accent hover:underline focus-ring rounded">
              Register
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
