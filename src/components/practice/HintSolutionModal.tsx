"use client";

import React, { useEffect, useState } from "react";
import { HelpCircle, Key, Lock, ChevronDown, ChevronRight, AlertTriangle, CheckCircle, X } from "lucide-react";

interface HintSolutionModalProps {
  questionSlug: string;
  initialHintsUsed: number;
  initialSolutionViewed: boolean;
  isGuest?: boolean;
  onRequireAuth?: () => void;
}

export function HintSolutionModal({
  questionSlug,
  initialHintsUsed,
  initialSolutionViewed,
  isGuest = false,
  onRequireAuth,
}: HintSolutionModalProps) {
  const [hintsUsed, setHintsUsed] = useState(initialHintsUsed);
  const [unlockedHints, setUnlockedHints] = useState<Record<number, string>>({});

  const [solutionViewed, setSolutionViewed] = useState(initialSolutionViewed);
  const [referenceQuery, setReferenceQuery] = useState("");
  const [solutionExplanation, setSolutionExplanation] = useState("");
  const [reloadUnlocked, setReloadUnlocked] = useState(0);
  const [restoreError, setRestoreError] = useState(false);

  const [confirmingSolution, setConfirmingSolution] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expandedHints, setExpandedHints] = useState<Record<number, boolean>>({
    1: initialHintsUsed >= 1,
    2: initialHintsUsed >= 2,
    3: initialHintsUsed >= 3,
  });

  useEffect(() => {
    if (isGuest || (!initialHintsUsed && !initialSolutionViewed)) return;
    const controller = new AbortController();
    const options = { cache: "no-store", signal: controller.signal } as const;
    const endpoint = "/api/questions/" + questionSlug;

    async function restore() {
      setRestoreError(false);
      const requests = Array.from({ length: initialHintsUsed }, (_, index) => {
        const n = index + 1;
        return fetch(endpoint + "/hints/" + n, options).then(async (response) => {
          if (!response.ok) throw new Error("Could not load hint");
          const data = await response.json();
          if (typeof data?.hint !== "string" || !data.hint) throw new Error("Missing hint");
          if (!controller.signal.aborted) setUnlockedHints((previous) => ({ ...previous, [n]: data.hint }));
        });
      });

      if (initialSolutionViewed) {
        requests.push(fetch(endpoint + "/solution", options).then(async (response) => {
          if (!response.ok) throw new Error("Could not load solution");
          const data = await response.json();
          if (typeof data?.referenceQuery !== "string" || !data.referenceQuery || typeof data.solutionExplanation !== "string") {
            throw new Error("Missing reference solution");
          }
          if (!controller.signal.aborted) {
            setReferenceQuery(data.referenceQuery);
            setSolutionExplanation(data.solutionExplanation);
          }
        }));
      }

      const restored = await Promise.allSettled(requests);
      if (!controller.signal.aborted) setRestoreError(restored.some((result) => result.status === "rejected"));
    }

    void restore();
    return () => controller.abort();
  }, [initialHintsUsed, initialSolutionViewed, isGuest, questionSlug, reloadUnlocked]);

  const toggleHintExpand = (idx: number) => {
    setExpandedHints((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleUnlockHint = async (n: number) => {
    if (isGuest) {
      onRequireAuth?.();
      return;
    }

    setLoadingAction(`hint-${n}`);
    setActionError(null);
    try {
      const res = await fetch(`/api/questions/${questionSlug}/hints/${n}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401) {
          onRequireAuth?.();
          return;
        }
        setActionError(data?.error?.message || data?.message || "Failed to unlock hint. Please try again.");
        return;
      }

      setUnlockedHints((prev) => ({ ...prev, [n]: data.hint }));
      setHintsUsed(data.hintsUsed);
      setExpandedHints((prev) => ({ ...prev, [n]: true }));
    } catch {
      setActionError("Network error while unlocking hint. Please try again.");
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
    setActionError(null);
    try {
      const res = await fetch(`/api/questions/${questionSlug}/solution`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401) {
          onRequireAuth?.();
          setConfirmingSolution(false);
          return;
        }
        setActionError(data?.error?.message || data?.message || "Failed to reveal solution. Please try again.");
        setConfirmingSolution(false);
        return;
      }

      setReferenceQuery(data.referenceQuery);
      setSolutionExplanation(data.solutionExplanation);
      setSolutionViewed(true);
      setConfirmingSolution(false);
    } catch {
      setActionError("Network error while unlocking solution. Please try again.");
      setConfirmingSolution(false);
    } finally {
      setLoadingAction(null);
    }
  };

  useEffect(() => {
    if (!confirmingSolution) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmingSolution(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmingSolution]);

  return (
    <div className="space-y-4">
      {actionError && (
        <div role="alert" className="p-3 rounded-lg bg-surface-raised border border-accent/40 text-accent-ink text-xs">
          {actionError}
        </div>
      )}
      {restoreError && (
        <div role="alert" className="flex items-center gap-2 text-sm text-text-muted">
          <span>Could not load previously unlocked content.</span>
          <button type="button" className="underline focus-ring" onClick={() => setReloadUnlocked((attempt) => attempt + 1)}>
            Retry
          </button>
        </div>
      )}
      {/* Hints Card */}
      <div className="border border-border rounded-xl bg-surface p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <HelpCircle className="w-4 h-4 text-accent-ink" />
            <span>Hints ({hintsUsed}/3 unlocked)</span>
          </div>
          {hintsUsed > 0 && (
            <span className="text-xs text-accent-ink font-medium">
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
                className="border border-border bg-surface"
              >
                <div className="flex items-center justify-between px-3 py-2 bg-surface-raised">
                  <button
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => toggleHintExpand(n)}
                    className="flex items-center gap-2 text-xs font-medium text-left flex-1 disabled:opacity-70"
                  >
                    {isUnlocked ? (
                      isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-text-muted" />
                      )
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-text-muted" />
                    )}
                    <span>Hint {n}</span>
                    {isUnlocked && (
                      <CheckCircle className="w-3 h-3 text-accent-ink" />
                    )}
                  </button>

                  {!isUnlocked && n <= hintsUsed && !restoreError && <span className="text-xs text-text-muted">Loading…</span>}
                  {!isUnlocked && n > hintsUsed && (
                    <button
                      type="button"
                      disabled={!canUnlock || loadingAction === `hint-${n}`}
                      onClick={() => handleUnlockHint(n)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-surface border border-border hover:border-accent text-text disabled:opacity-40 transition-colors"
                    >
                      {loadingAction === `hint-${n}`
                        ? "Unlocking..."
                        : `Unlock (-20% XP)`}
                    </button>
                  )}
                </div>

                {isUnlocked && isExpanded && (
                  <div className="p-3 text-xs text-text-muted bg-surface border-t border-border font-mono leading-relaxed whitespace-pre-wrap">
                    {unlockedHints[n]}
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
            <Key className="w-4 h-4 text-accent-ink" />
            <span>Reference Solution</span>
          </div>
          {solutionViewed && (
            <span className="text-xs text-accent-ink font-medium">
              Solution viewed (0 XP)
            </span>
          )}
        </div>

        {solutionViewed && !referenceQuery ? (
          <p role="status" className="text-xs text-text-muted">{restoreError ? "Solution unavailable." : "Loading reference solution…"}</p>
        ) : solutionViewed ? (
          <div className="space-y-3 mt-3">
            <div>
              <div className="text-xs font-semibold text-text-muted mb-1">
                Reference SQL:
              </div>
              <pre className="p-3 bg-surface-raised border border-border rounded-lg text-xs font-mono text-accent-ink overflow-x-auto">
                {referenceQuery}
              </pre>
            </div>
            {solutionExplanation && (
              <div>
                <div className="text-xs font-semibold text-text-muted mb-1">
                  Explanation:
                </div>
                <div className="p-3 bg-surface border border-border rounded-lg text-xs text-text-muted leading-relaxed whitespace-pre-wrap">
                  {solutionExplanation}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-2">
            <p className="text-xs text-text-muted mb-3">
              Need to see how an expert wrote this query? You can view the full reference solution and explanation, but this will reduce the XP award for this question to 0.
            </p>
            <button
              type="button"
              onClick={() => setConfirmingSolution(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-surface border border-border hover:border-accent text-text transition-colors"
            >
              <Key className="w-3.5 h-3.5 text-accent-ink" />
              <span>Reveal Reference Solution</span>
            </button>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmingSolution && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmingSolution(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="solution-confirm-title"
            className="dd-unfurl dd-prism-edge bg-bg text-text border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div id="solution-confirm-title" className="flex items-center gap-2 text-accent-ink font-bold">
                <AlertTriangle className="w-5 h-5" />
                <span>Reveal Reference Solution?</span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmingSolution(false)}
                aria-label="Close confirmation dialog"
                className="p-1 rounded text-text-muted hover:text-text focus-ring"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-text-muted leading-relaxed">
              Viewing the official reference solution will permanently forfeit all XP for this question (award drops to 0 XP).
            </p>
            <p className="text-xs text-text-muted">
              We strongly recommend trying all 3 hints first before revealing the complete solution.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmingSolution(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-surface-raised text-text hover:bg-surface border border-border focus-ring"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loadingAction === "solution"}
                onClick={handleRevealSolution}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-accent text-on-accent font-bold hover:opacity-90 disabled:opacity-50 focus-ring"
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
