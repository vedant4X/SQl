"use client";

import { useState } from "react";
import Link from "next/link";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error?.message || "Failed to process request. Please try again.");
        setLoading(false);
        return;
      }

      setSubmitted(true);
      setMessage(data.data?.message || "If that email is registered, a code was sent.");
      setLoading(false);
    } catch {
      setError("An unexpected network error occurred. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-surface border border-accent/40 text-accent-ink text-sm"
        >
          {error}
        </div>
      )}

      {submitted && message ? (
        <div className="space-y-4 text-center">
          <div
            role="status"
            className="p-4 rounded-lg bg-surface border border-accent/30 text-text text-sm"
          >
            <p className="font-semibold text-accent-ink mb-1">Check your inbox</p>
            <p>{message}</p>
          </div>
          <Link
            href={`/reset-password?email=${encodeURIComponent(email)}`}
            className="btn-sweep block w-full py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring shadow-md text-center"
          >
            Enter Verification Code
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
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
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-sweep w-full py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring mt-6 shadow-md disabled:opacity-50"
          >
            {loading ? "Sending..." : "Send Reset Code"}
          </button>
        </form>
      )}
    </div>
  );
}
