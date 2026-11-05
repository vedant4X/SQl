import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: `Create Account - ${BRAND_NAME}`,
  description: "Register for a free Quro account to save SQL solutions and track progress.",
};

export default function RegisterPage() {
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
            <h1 className="text-2xl font-bold tracking-tight text-text">Create your account</h1>
            <p className="text-sm text-text-muted mt-1">
              Start mastering MySQL 8.4 queries with deterministic feedback.
            </p>
          </div>

          <form className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-mono text-text-muted mb-1.5 uppercase">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                required
                className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted/50 focus-ring"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="displayName" className="block text-xs font-mono text-text-muted mb-1.5 uppercase">
                Display Name
              </label>
              <input
                id="displayName"
                type="text"
                required
                className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted/50 focus-ring"
                placeholder="Ada Lovelace"
              />
            </div>

            <div>
              <label htmlFor="username" className="block text-xs font-mono text-text-muted mb-1.5 uppercase">
                Username (Optional)
              </label>
              <input
                id="username"
                type="text"
                className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted/50 focus-ring"
                placeholder="adalovelace"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-mono text-text-muted mb-1.5 uppercase">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted/50 focus-ring"
                placeholder="••••••••••••"
              />
              <p className="text-xs text-text-muted mt-1">8 to 72 bytes, with at least one letter and one number.</p>
            </div>

            <button
              type="submit"
              className="btn-sweep w-full py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring mt-6 shadow-md"
            >
              Register Account
            </button>
          </form>

          <div className="text-center mt-6 pt-6 border-t border-border text-sm text-text-muted">
            Already have an account?{" "}
            <Link href="/login" className="text-accent hover:underline focus-ring rounded">
              Log in
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
