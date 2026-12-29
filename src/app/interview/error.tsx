"use client";

import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export default function InterviewError({ reset }: { reset: () => void }) {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />
      <main id="main-content" className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-10">
        <h1 className="text-3xl font-bold">SQL Interview Practice</h1>
        <p role="alert" className="my-4 text-text-muted">Could not load interview questions.</p>
        <button type="button" onClick={reset} className="rounded-lg border border-border px-4 py-2 focus-ring">
          Try again
        </button>
      </main>
      <Footer />
    </div>
  );
}
