"use client";

import React, { useState } from "react";
import { HelpCircle, Key, Lock, ChevronDown, ChevronRight, AlertTriangle, CheckCircle, X } from "lucide-react";

interface HintSolutionModalProps {
  questionSlug: string;
  hints: string[];
  initialHintsUsed: number;
  initialSolutionViewed: boolean;
  initialReferenceQuery?: string;
  initialSolutionExplanation?: string;
  isGuest?: boolean;
  onRequireAuth?: () => void;
}

export function HintSolutionModal({
  questionSlug,
  hints,
  initialHintsUsed,
  initialSolutionViewed,
  initialReferenceQuery,
  initialSolutionExplanation,
  isGuest = false,
  onRequireAuth,
}: HintSolutionModalProps) {
  const [hintsUsed, setHintsUsed] = useState(initialHintsUsed);
  const [unlockedHints, setUnlockedHints] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    for (let i = 0; i < initialHintsUsed; i++) {
      if (hints[i]) initial[i + 1] = hints[i];
    }
    return initial;
  });

  const [solutionViewed, setSolutionViewed] = useState(initialSolutionViewed);
  const [referenceQuery, setReferenceQuery] = useState(initialReferenceQuery || "");
  const [solutionExplanation, setSolutionExplanation] = useState(initialSolutionExplanation || "");

  const [confirmingSolution, setConfirmingSolution] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [expandedHints, setExpandedHints] = useState<Record<number, boolean>>({
    1: initialHintsUsed >= 1,
    2: initialHintsUsed >= 2,
    3: initialHintsUsed >= 3,
  });

  const toggleHintExpand = (idx: number) => {
    setExpandedHints((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleUnlockHint = async (n: number) => {
    if (isGuest) {
      onRequireAuth?.();
      return;
    }

    setLoadingAction(`hint-${n}`);
    try {
      const res = await fetch(`/api/questions/${questionSlug}/hints/${n}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        if (res.status === 401) onRequireAuth?.();
        return;
      }

      const data = await res.json();
      setUnlockedHints((prev) => ({ ...prev, [n]: data.hint }));
      setHintsUsed(data.hintsUsed);
      setExpandedHints((prev) => ({ ...prev, [n]: true }));
    } catch {
      // ignore
    } finally {
      setLoadingAction(null);
    }
  };

  const handleRevealSolution = async () => {
    if (isGuest) {
      onRequireAuth?.();
      return;
    }

    setLoadingAction("solution");
    try {
      const res = await fetch(`/api/questions/${questionSlug}/solution`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });

      if (!res.ok) {
        if (res.status === 401) onRequireAuth?.();
        return;
      }

      const data = await res.json();
      setReferenceQuery(data.referenceQuery);
      setSolutionExplanation(data.solutionExplanation);
      setSolutionViewed(true);
      setConfirmingSolution(false);
    } catch {
      // ignore
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hints Card */}
      <div className="border border-border rounded-xl bg-surface p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <HelpCircle className="w-4 h-4 text-primary-500" />
            <span>Hints ({hintsUsed}/3 unlocked)</span>
          </div>
          {hintsUsed > 0 && (
            <span className="text-xs text-amber-500 font-medium">
              -{hintsUsed * 20}% XP penalty
            </span>
          )}
        </div>

        <div className="space-y-2">
          {[1, 2, 3].map((n) => {
            const isUnlocked = n <= hintsUsed && !!unlockedHints[n];
            const isExpanded = !!expandedHints[n];
            const canUnlock = n === hintsUsed + 1;

            return (
              <div
                key={n}
                className="border border-border/80 rounded-lg overflow-hidden bg-surface-muted/20"
              >
                <div className="flex items-center justify-between px-3 py-2 bg-surface-muted/40">
                  <button
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => toggleHintExpand(n)}
                    className="flex items-center gap-2 text-xs font-medium text-left flex-1 disabled:opacity-70"
                  >
                    {isUnlocked ? (
                      isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-foreground/50" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-foreground/50" />
                      )
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-foreground/40" />
                    )}
                    <span>Hint {n}</span>
                    {isUnlocked && (
                      <CheckCircle className="w-3 h-3 text-emerald-400" />
                    )}
                  </button>

                  {!isUnlocked && (
                    <button
                      type="button"
                      disabled={!canUnlock || loadingAction === `hint-${n}`}
                      onClick={() => handleUnlockHint(n)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-surface border border-border hover:border-primary-500 text-foreground disabled:opacity-40 transition-colors"
                    >
                      {loadingAction === `hint-${n}`
                        ? "Unlocking..."
                        : `Unlock (-20% XP)`}
                    </button>
                  )}
                </div>

                {isUnlocked && isExpanded && (
                  <div className="p-3 text-xs text-foreground/80 bg-surface border-t border-border/40 font-mono leading-relaxed whitespace-pre-wrap">
                    {unlockedHints[n] || hints[n - 1]}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Solution Card */}
      <div className="border border-border rounded-xl bg-surface p-4 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Key className="w-4 h-4 text-primary-500" />
            <span>Reference Solution</span>
          </div>
          {solutionViewed && (
            <span className="text-xs text-amber-500 font-medium">
              Solution viewed (0 XP)
            </span>
          )}
        </div>

        {solutionViewed ? (
          <div className="space-y-3 mt-3">
            <div>
              <div className="text-xs font-semibold text-foreground/70 mb-1">
                Reference SQL:
              </div>
              <pre className="p-3 bg-surface-muted border border-border rounded-lg text-xs font-mono text-emerald-400 overflow-x-auto">
                {referenceQuery}
              </pre>
            </div>
            {solutionExplanation && (
              <div>
                <div className="text-xs font-semibold text-foreground/70 mb-1">
                  Explanation:
                </div>
                <div className="p-3 bg-surface border border-border rounded-lg text-xs text-foreground/80 leading-relaxed whitespace-pre-wrap">
                  {solutionExplanation}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-2">
            <p className="text-xs text-foreground/60 mb-3">
              Need to see how an expert wrote this query? You can view the full reference solution and explanation, but this will reduce the XP award for this question to 0.
            </p>
            <button
              type="button"
              onClick={() => setConfirmingSolution(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-surface border border-border hover:border-amber-500/50 text-foreground transition-colors"
            >
              <Key className="w-3.5 h-3.5 text-amber-500" />
              <span>Reveal Reference Solution</span>
            </button>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmingSolution && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-500 font-bold">
                <AlertTriangle className="w-5 h-5" />
                <span>Reveal Reference Solution?</span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmingSolution(false)}
                className="text-foreground/50 hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-foreground/80 leading-relaxed">
              Viewing the official reference solution will permanently forfeit all XP for this question (award drops to 0 XP).
            </p>
            <p className="text-xs text-foreground/60">
              We strongly recommend trying all 3 hints first before revealing the complete solution.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmingSolution(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-surface-muted text-foreground hover:bg-surface border border-border"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loadingAction === "solution"}
                onClick={handleRevealSolution}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-black font-bold hover:bg-amber-600 disabled:opacity-50"
              >
                {loadingAction === "solution" ? "Revealing..." : "I Understand, Reveal Solution"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
