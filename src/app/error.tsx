"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error boundary triggered:", error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md mx-auto">
          <span className="text-xs font-mono uppercase tracking-widest text-accent-ink mb-2 block">
            EXECUTION FAULT
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text mb-4">
            Something went wrong
          </h1>
          <p className="text-base text-text-muted mb-8">
            An unexpected error interrupted this view. You can retry the operation or return to the curriculum.
          </p>
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => reset()}
              className="btn-sweep px-6 py-2.5 rounded-full bg-accent text-on-accent font-medium text-sm focus-ring"
            >
              Try again
            </button>
            <Link
              href="/"
              className="px-6 py-2.5 rounded-full border border-border text-text hover:border-accent text-sm font-medium transition-colors focus-ring"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
