"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { runGuestMerge } from "@/lib/auth-client";
import { useSession } from "@/components/auth/session-provider";

export function LoginForm() {
  const router = useRouter();
  const { setUser } = useSession();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error?.message || "Invalid email/username or password");
        setLoading(false);
        return;
      }

      // Successful login -> trigger guest merge if applicable
      await runGuestMerge();
      if (data.data?.user) {
        setUser(data.data.user);
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("An unexpected network error occurred. Please try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-surface border border-accent/40 text-accent-ink text-sm"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="identifier"
          className="block text-xs font-mono text-text-muted mb-1.5 uppercase"
        >
          Email or Username
        </label>
        <input
          id="identifier"
          type="text"
          name="identifier"
          required
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
          placeholder="you@example.com or username"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="password"
            className="text-xs font-mono text-text-muted uppercase"
          >
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-xs text-text-muted hover:text-accent-ink focus-ring rounded"
          >
            Forgot password?
          </Link>
        </div>
        <input
          id="password"
          type="password"
          name="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
          placeholder="••••••••••••"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="btn-sweep w-full py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring mt-6 shadow-md disabled:opacity-50"
      >
        {loading ? "Signing in..." : "Sign In"}
      </button>
    </form>
  );
}
