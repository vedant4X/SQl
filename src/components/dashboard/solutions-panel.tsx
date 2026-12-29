"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Code2, Copy, ExternalLink, X } from "lucide-react";

interface SolutionItem {
  questionId: string;
  title: string;
  problemNumber?: number | null;
  topicSlug: string;
  topicTitle?: string;
  difficulty: "easy" | "medium" | "hard";
  attempts: number;
  hintsUsed: number;
  firstSolvedAt: string | null;
  bestRuntimeMs: number | null;
  lastSolvedQuery: string;
  lastSolvedAt: string | null;
}

interface SolutionsPanelProps {
  timezone: string;
}

function formatDateInTimeZone(iso: string | null, timeZone: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  }
}

export function SolutionsPanel({ timezone }: SolutionsPanelProps) {
  const [page, setPage] = useState(1);
  const [solutions, setSolutions] = useState<SolutionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSolution, setSelectedSolution] = useState<SolutionItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadSolutions() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/solutions?page=${page}&pageSize=10`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          if (!cancelled) {
            setError(data?.message || "Failed to load saved solutions.");
          }
          return;
        }
        if (!cancelled) {
          setSolutions(Array.isArray(data.solutions) ? data.solutions : []);
          setTotal(Number(data.total || 0));
          setTotalPages(Number(data.totalPages || 0));
        }
      } catch {
        if (!cancelled) {
          setError("Network error while loading your solutions.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadSolutions();
    return () => {
      cancelled = true;
    };
  }, [page]);

  useEffect(() => {
    if (!selectedSolution && !detailLoading && !detailError) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedSolution(null);
        setDetailError(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedSolution, detailLoading, detailError]);

  const handleViewSolution = async (questionId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    setCopied(false);
    try {
      const res = await fetch(`/api/solutions/${encodeURIComponent(questionId)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setDetailError(data?.error || "Failed to load solution details.");
        return;
      }
      setSelectedSolution(data as SolutionItem);
    } catch {
      setDetailError("Network error while loading solution details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCopySql = async () => {
    if (!selectedSolution) return;
    try {
      await navigator.clipboard.writeText(selectedSolution.lastSolvedQuery);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  return (
    <section
      aria-labelledby="your-solutions-heading"
      data-testid="solutions-panel"
      className="rounded-card bg-surface border border-border p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border mb-4">
        <div>
          <h2 id="your-solutions-heading" className="text-lg font-bold text-text">
            Your Solutions
          </h2>
          <p className="text-xs text-text-muted mt-0.5">
            Latest accepted SQL queries saved to your account ({total} total).
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-surface-raised border border-accent/40 text-accent-ink text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div role="status" className="py-10 text-center text-sm text-text-muted">
          Loading your solutions...
        </div>
      ) : solutions.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-text-muted mb-5">
            Solve a question to see your solutions here.
          </p>
          <Link
            href="/curriculum"
            className="inline-flex px-6 py-2.5 rounded-full border border-border hover:border-accent text-text text-sm font-medium transition-colors focus-ring"
          >
            Go to Curriculum
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-mono uppercase text-text-muted">
                  <th className="py-2.5 pr-4">Question</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Difficulty</th>
                  <th className="py-2.5 px-3 hidden md:table-cell">Attempts</th>
                  <th className="py-2.5 px-3 hidden md:table-cell">Best Time</th>
                  <th className="py-2.5 px-3 hidden lg:table-cell">Solved At</th>
                  <th className="py-2.5 pl-3 text-right">Query</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {solutions.map((s) => (
                  <tr key={s.questionId} className="hover:bg-surface-raised/60 transition-colors">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/practice/${s.questionId}`}
                        className="font-medium text-text hover:text-accent-ink transition-colors focus-ring rounded inline-flex items-center gap-1.5"
                      >
                        <span>
                          {s.problemNumber != null && (
                            <>
                              <span className="font-mono text-text-muted mr-1.5">
                                {s.topicTitle ? "Q" : "#"}{s.problemNumber}
                              </span>{" "}
                            </>
                          )}
                          {s.title}
                        </span>
                      </Link>
                      {s.topicTitle && <p className="mt-0.5 text-xs text-text-muted">{s.topicTitle}</p>}
                      <div className="text-xs font-mono text-text-muted sm:hidden mt-0.5">
                        {s.difficulty.toUpperCase()} • {s.attempts} attempts
                        {s.bestRuntimeMs !== null ? ` • ${s.bestRuntimeMs}ms` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-3 hidden sm:table-cell">
                      <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-surface-raised border border-border text-text">
                        {s.difficulty}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-text-muted hidden md:table-cell">
                      {s.attempts}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-text-muted hidden md:table-cell">
                      {s.bestRuntimeMs !== null ? `${s.bestRuntimeMs}ms` : "—"}
                    </td>
                    <td className="py-3 px-3 text-xs text-text-muted hidden lg:table-cell whitespace-nowrap">
                      {formatDateInTimeZone(s.lastSolvedAt, timezone)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        data-testid={`view-solution-${s.questionId}`}
                        onClick={() => handleViewSolution(s.questionId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg hover:border-accent text-text hover:text-accent-ink text-xs font-medium transition-[border-color] focus-ring whitespace-nowrap"
                      >
                        <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View SQL</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-border text-xs">
              <span className="font-mono text-text-muted">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg text-text hover:border-accent disabled:opacity-40 focus-ring"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg text-text hover:border-accent disabled:opacity-40 focus-ring"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Solution Detail Modal */}
      {(selectedSolution || detailLoading || detailError) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedSolution(null);
              setDetailError(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="solution-detail-title"
            className="dd-unfurl dd-prism-edge bg-bg text-text border border-border rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-border">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-accent-ink block mb-1">
                  Accepted Solution
                </span>
                <h3 id="solution-detail-title" className="text-lg font-bold text-text">
                  {selectedSolution ? (
                    <>
                      {selectedSolution.problemNumber != null && (
                        <>
                          <span className="font-mono text-text-muted mr-1.5">
                            {selectedSolution.topicTitle ? "Q" : "#"}{selectedSolution.problemNumber}
                          </span>{" "}
                        </>
                      )}
                      {selectedSolution.title}
                    </>
                  ) : (
                    "Loading solution..."
                  )}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close solution modal"
                onClick={() => {
                  setSelectedSolution(null);
                  setDetailError(null);
                }}
                className="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-raised focus-ring"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {detailLoading ? (
              <div role="status" className="py-8 text-center text-sm text-text-muted">
                Loading query...
              </div>
            ) : detailError ? (
              <div role="alert" className="p-4 rounded-xl bg-surface-raised border border-accent/40 text-accent-ink text-sm">
                {detailError}
              </div>
            ) : selectedSolution ? (
              <>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-text-muted">
                  <span>Difficulty: {selectedSolution.difficulty.toUpperCase()}</span>
                  <span>•</span>
                  <span>Attempts: {selectedSolution.attempts}</span>
                  <span>•</span>
                  <span>Hints used: {selectedSolution.hintsUsed}</span>
                  {selectedSolution.bestRuntimeMs !== null && (
                    <>
                      <span>•</span>
                      <span>Best: {selectedSolution.bestRuntimeMs}ms</span>
                    </>
                  )}
                </div>

                <div className="relative rounded-xl border border-border bg-surface p-4">
                  <div className="flex justify-end mb-2">
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-bg text-xs text-text hover:border-accent focus-ring"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy SQL</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-xs font-mono text-text overflow-x-auto whitespace-pre-wrap break-words">
                    <code>{selectedSolution.lastSolvedQuery}</code>
                  </pre>
                </div>

                <div className="flex items-center justify-between pt-2 text-xs text-text-muted">
                  <span>Solved {formatDateInTimeZone(selectedSolution.lastSolvedAt, timezone)}</span>
                  <Link
                    href={`/practice/${selectedSolution.questionId}`}
                    className="inline-flex items-center gap-1.5 text-accent-ink hover:underline font-medium focus-ring rounded"
                  >
                    <span>Open in Practice IDE</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
