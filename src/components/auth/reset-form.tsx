"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

export function ResetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") || "";

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, code, newPassword }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        if (data.error?.fields) {
          setFieldErrors(data.error.fields);
        }
        setError(data.error?.message || "Invalid or expired reset code");
        setLoading(false);
        return;
      }

      setSuccess(true);
      setLoading(false);
      setTimeout(() => {
        router.push("/login");
      }, 2000);
    } catch {
      setError("An unexpected network error occurred. Please try again.");
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="text-center space-y-4">
        <div
          role="status"
          className="p-4 rounded-lg bg-surface border border-accent/30 text-text text-sm"
        >
          <p className="font-semibold text-accent-ink mb-1">Password reset successful!</p>
          <p className="text-text-muted">Redirecting you to the sign-in page...</p>
        </div>
        <Link
          href="/login"
          className="btn-sweep inline-block px-6 py-2.5 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring shadow-md"
        >
          Go to Sign In
        </Link>
      </div>
    );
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
          Account Email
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
          htmlFor="code"
          className="block text-xs font-mono text-text-muted mb-1.5 uppercase"
        >
          6-Digit Verification Code
        </label>
        <input
          id="code"
          type="text"
          name="code"
          required
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text font-mono text-center tracking-widest text-lg placeholder-text-muted focus-ring"
          placeholder="123456"
          aria-invalid={Boolean(fieldErrors.code)}
        />
        {fieldErrors.code && (
          <p className="text-xs text-accent-ink mt-1">{fieldErrors.code}</p>
        )}
      </div>

      <div>
        <label
          htmlFor="newPassword"
          className="block text-xs font-mono text-text-muted mb-1.5 uppercase"
        >
          New Password
        </label>
        <input
          id="newPassword"
          type="password"
          name="newPassword"
          required
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
          placeholder="••••••••••••"
          aria-invalid={Boolean(fieldErrors.newPassword)}
        />
        <p className="text-xs text-text-muted mt-1">
          8 to 72 bytes, with at least one letter and one number.
        </p>
        {fieldErrors.newPassword && (
          <p className="text-xs text-accent-ink mt-1">{fieldErrors.newPassword}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={loading}
        className="btn-sweep w-full py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring mt-6 shadow-md disabled:opacity-50"
      >
        {loading ? "Resetting password..." : "Set New Password"}
      </button>
    </form>
  );
}
