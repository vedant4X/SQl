"use client";

import React from "react";
import Link from "next/link";
import { Lock, Sparkles, X, UserPlus, LogIn } from "lucide-react";

interface GuestSubmitModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GuestSubmitModal({ isOpen, onClose }: GuestSubmitModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-surface border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary-500 font-bold text-base">
            <Lock className="w-5 h-5" />
            <span>Submission Requires Account</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-foreground/50 hover:text-foreground hover:bg-surface-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <p className="text-sm text-foreground/80 leading-relaxed">
            You can run queries against the public sample dataset anytime for free. To test your query against hidden test cases, earn XP, level up, and record saved solutions, create a free account or log in!
          </p>

          <div className="bg-surface-muted/60 border border-border/80 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-foreground/90">
              <Sparkles className="w-4 h-4 text-primary-500" />
              <span>With a free Quro account:</span>
            </div>
            <ul className="space-y-1.5 pl-6 list-disc text-foreground/70">
              <li>Test against 2 hidden edge test cases per question</li>
              <li>Earn XP and level up your SQL mastery badge</li>
              <li>Autosave drafts and review your past solved queries</li>
              <li>Track curriculum completion across all 10 levels</li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
          <Link
            href="/register"
            className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-xl bg-primary-500 text-primary-foreground hover:bg-primary-600 transition-colors shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            <span>Create Account</span>
          </Link>

          <Link
            href="/login"
            className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-xl bg-surface border border-border text-foreground hover:bg-surface-muted transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </Link>
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-foreground/50 hover:text-foreground underline decoration-border"
          >
            Continue practicing as guest (Run query only)
          </button>
        </div>
      </div>
    </div>
  );
}
