"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Lock, Sparkles, X, UserPlus, LogIn } from "lucide-react";
import { useSession } from "@/components/auth/session-provider";

interface GuestSubmitModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GuestSubmitModal({ isOpen, onClose }: GuestSubmitModalProps) {
  const { googleSignIn } = useSession();
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-submit-modal-title"
        className="dd-unfurl dd-prism-edge bg-bg text-text border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <div id="guest-submit-modal-title" className="flex items-center gap-2 text-accent-ink font-bold text-base">
            <Lock className="w-5 h-5" />
            <span>Submission Requires Account</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg text-text-muted hover:text-text hover:bg-surface-raised transition-colors focus-ring"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <p className="text-sm text-text-muted leading-relaxed">
            You can run queries against the public sample dataset anytime for free. To test your query against hidden test cases, earn XP, level up, and record saved solutions, create a free account or log in!
          </p>

          <div className="bg-surface-raised border border-border rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-text">
              <Sparkles className="w-4 h-4 text-accent-ink" />
              <span>With a free Quro account:</span>
            </div>
            <ul className="space-y-1.5 pl-6 list-disc text-text-muted">
              <li>Test against 2 hidden edge test cases per question</li>
              <li>Earn XP and level up your SQL mastery badge</li>
              <li>Autosave drafts and review your past solved queries</li>
              <li>Track curriculum completion across all 10 levels</li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
          {!googleSignIn && (
            <Link
              href="/register"
              className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-xl bg-accent text-on-accent hover:opacity-90 transition-opacity shadow-sm focus-ring"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Account</span>
            </Link>
          )}

          <Link
            href="/login"
            className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-xl bg-surface border border-border text-text hover:bg-surface-raised transition-colors focus-ring"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </Link>
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-text-muted hover:text-text underline decoration-border focus-ring rounded"
          >
            Continue practicing as guest (Run query only)
          </button>
        </div>
      </div>
    </div>
  );
}
