"use client";

import { useState } from "react";
import Image from "next/image";
import type { AuthResponse } from "@/lib/auth-client";

export function GoogleButton({ action = "sign-in" }: { action?: "sign-in" | "link" }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function continueWithGoogle() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result: AuthResponse<{ authorizationUrl: string }> = await response.json();
      if (response.ok && result.data?.authorizationUrl) {
        window.location.assign(result.data.authorizationUrl);
        return;
      }
      setError(result.error?.message ?? "Could not open Google sign-in. Please try again.");
    } catch {
      setError("Could not open Google sign-in. Please try again.");
    }
    setPending(false);
  }

  const linking = action === "link";

  return (
    <div className={`space-y-2 ${linking ? "" : "text-center"}`}>
      <button
        type="button"
        onClick={continueWithGoogle}
        disabled={pending}
        aria-label={linking ? "Link Google account" : "Sign in with Google"}
        aria-busy={pending}
        className={`rounded-full focus-ring hover:opacity-90 disabled:opacity-50 ${linking ? "border border-border px-5 py-2 text-sm font-medium" : ""}`}
      >
        {linking ? "Link Google account" : (
          <Image src="/google-sign-in.png" width={180} height={40} unoptimized alt="" />
        )}
      </button>
      {error && <p role="alert" className="text-sm text-accent-ink">{error}</p>}
    </div>
  );
}
