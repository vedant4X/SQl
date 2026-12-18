"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { runGuestMerge } from "@/lib/auth-client";

export function GoogleSignInComplete() {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void runGuestMerge().finally(() => router.replace("/dashboard"));
  }, [router]);

  return (
    <main id="main-content" className="mx-auto max-w-md space-y-4 px-4 py-12">
      <h1 className="text-2xl font-bold">Signed in with Google</h1>
      <p role="status" className="text-text-muted">Opening your dashboard…</p>
      <Link href="/dashboard" className="rounded text-accent-ink underline focus-ring">
        Go to dashboard
      </Link>
    </main>
  );
}
