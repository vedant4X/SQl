"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { runGuestMerge } from "@/lib/auth-client";
import { useSession } from "@/components/auth/session-provider";

export function RegisterForm() {
  const router = useRouter();
  const { setUser } = useSession();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          displayName,
          username: username.trim() ? username : undefined,
          password,
        }),
      });

      let data: { ok?: boolean; data?: { user?: unknown }; error?: { message?: string; fields?: Record<string, string> } } | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!res.ok || !data?.ok) {
        if (data?.error?.fields) {
          setFieldErrors(data.error.fields);
        }
        setError(
          data?.error?.message ||
            (res.status >= 500
              ? "Server error during registration. Please try again later."
              : "Registration failed. Please check your inputs.")
        );
        setLoading(false);
        return;
      }

      // Successful register -> trigger guest merge
      await runGuestMerge();
      if (data.data?.user) {
        setUser(data.data.user as Parameters<typeof setUser>[0]);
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
          htmlFor="email"
          className="block text-xs font-mono text-text-muted mb-1.5 uppercase"
        >
          Email Address
        </label>
        <input
          id="email"
          type="email"
          name="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
          placeholder="you@example.com"
          aria-invalid={Boolean(fieldErrors.email)}
        />
        {fieldErrors.email && (
          <p className="text-xs text-accent-ink mt-1">{fieldErrors.email}</p>
        )}
      </div>

      <div>
        <label
          htmlFor="displayName"
          className="block text-xs font-mono text-text-muted mb-1.5 uppercase"
        >
          Display Name
        </label>
        <input
          id="displayName"
          type="text"
          name="displayName"
          required
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
          placeholder="Ada Lovelace"
          aria-invalid={Boolean(fieldErrors.displayName)}
        />
        {fieldErrors.displayName && (
          <p className="text-xs text-accent-ink mt-1">{fieldErrors.displayName}</p>
        )}
      </div>

      <div>
        <label
          htmlFor="username"
          className="block text-xs font-mono text-text-muted mb-1.5 uppercase"
        >
          Username (Optional)
        </label>
        <input
          id="username"
          type="text"
          name="username"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
          placeholder="adalovelace"
          aria-invalid={Boolean(fieldErrors.username)}
        />
        {fieldErrors.username && (
          <p className="text-xs text-accent-ink mt-1">{fieldErrors.username}</p>
        )}
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-xs font-mono text-text-muted mb-1.5 uppercase"
        >
          Password
        </label>
        <input
          id="password"
          type="password"
          name="password"
          required
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
          placeholder="••••••••••••"
          aria-invalid={Boolean(fieldErrors.password)}
        />
        <p className="text-xs text-text-muted mt-1">
          8 to 72 bytes, with at least one letter and one number.
        </p>
        {fieldErrors.password && (
          <p className="text-xs text-accent-ink mt-1">{fieldErrors.password}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={loading}
        className="btn-sweep w-full py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring mt-6 shadow-md disabled:opacity-50"
      >
        {loading ? "Creating account..." : "Register Account"}
      </button>
    </form>
  );
}
