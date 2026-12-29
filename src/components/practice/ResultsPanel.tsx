"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, AlertTriangle, Clock, Award, Table, Layers, ArrowRight } from "lucide-react";
import type { SampleDiff } from "@/server/judge/judge";
import type { PlanCheckFeedback } from "@/server/judge/explain";
import type { NextQuestionRef } from "@/server/curriculum/catalog";

export interface RunResult {
  success: boolean;
  columns?: string[];
  rows?: unknown[][];
  rowCount?: number;
  truncated?: boolean;
  executionTimeMs?: number;
  error?: {
    code: string;
    message: string;
  };
}

export interface SubmitResult {
  verdict: "correct" | "incorrect" | "error" | "timeout";
  passed: number;
  total: number;
  runtimeMs: number;
  xpAwarded: number;
  solutionSaved?: boolean;
  savedAt?: string;
  sampleDiff?: SampleDiff;
  planFeedback?: PlanCheckFeedback;
  error?: {
    code: string;
    message: string;
  };
  message?: string;
  idempotentReplay?: boolean;
}

interface ResultsPanelProps {
  runResult: RunResult | null;
  submitResult: SubmitResult | null;
  lastAction: "run" | "submit" | null;
  nextQuestion?: NextQuestionRef | null;
  questionNumber?: number;
  questionTitle?: string;
  isInterview?: boolean;
  isExecuting?: boolean;
}

export function ResultsPanel({
  runResult,
  submitResult,
  lastAction,
  nextQuestion,
  questionNumber,
  questionTitle,
  isInterview = false,
  isExecuting = false,
}: ResultsPanelProps) {
  const [activeTab, setActiveTab] = useState<"output" | "testcases" | "diff">("output");

  const numberPrefix = isInterview ? "Q" : "#";

  if (isExecuting) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="dd-scanline is-running flex flex-col items-center justify-center gap-3 p-8 text-center text-muted border border-border rounded-xl bg-surface h-full min-h-[160px]"
      >
        <div className="dd-spinner dd-spinner--lg" aria-hidden="true" />
        <p className="text-sm font-medium text-fg">
          {lastAction === "submit" ? "Submitting" : "Running"}{" "}
          {questionNumber != null && questionTitle ? (
            <>
              <span data-testid="results-executing-problem-number" className="font-mono text-accent-ink">
                {numberPrefix}{questionNumber}
              </span>{" "}
              <span>{questionTitle}</span>
            </>
          ) : (
            "query"
          )}{" "}
          against MySQL 8.4...
        </p>
      </div>
    );
  }

  if (!lastAction) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center text-text-muted border border-border rounded-xl bg-surface h-full min-h-[160px]">
        <Layers className="w-8 h-8 mb-2 text-text-muted" />
        <p className="text-sm font-medium">Ready to run</p>
        <p className="text-xs text-text-muted mt-1">
          Click <strong>Run</strong> to test query against the sample dataset or <strong>Submit</strong> to evaluate against all test cases.
        </p>
      </div>
    );
  }

  // Active status header
  const isSubmit = lastAction === "submit" && submitResult !== null;
  const allTestsPassedOnSubmit = Boolean(
    submitResult &&
      submitResult.verdict === "correct" &&
      submitResult.total > 0 &&
      submitResult.passed === submitResult.total
  );
  const isCorrect = isSubmit && submitResult.verdict === "correct";
  const isIncorrect = isSubmit && submitResult.verdict === "incorrect";
  const isError =
    (isSubmit && (submitResult.verdict === "error" || submitResult.verdict === "timeout")) ||
    (!isSubmit && runResult && !runResult.success);

  const errorMessage = isSubmit
    ? submitResult.error?.message
    : runResult?.error?.message;

  const errorCode = isSubmit
    ? submitResult.error?.code
    : runResult?.error?.code;

  return (
    <div className="dd-scanline flex flex-col h-full bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
      {/* Result Status Header */}
      <div className="p-4 border-b border-border bg-surface-raised">
        {questionNumber != null && questionTitle && (
          <div
            data-testid="results-problem-label"
            className="flex items-center gap-1.5 text-xs text-text-muted mb-2.5 min-w-0"
          >
            <span className="font-mono font-semibold text-accent-ink shrink-0">
              {numberPrefix}{questionNumber}
            </span>
            <span className="font-medium text-text truncate">{questionTitle}</span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {isSubmit ? (
              isCorrect ? (
                <div className="flex items-center gap-2 bg-accent text-on-accent font-bold text-sm px-3 py-1 rounded-full border border-accent">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Accepted (All {submitResult.total} Tests Passed)</span>
                </div>
              ) : isIncorrect ? (
                <div className="flex items-center gap-2 bg-danger/10 text-danger font-bold text-sm px-3 py-1 rounded-full border border-danger/50">
                  <XCircle className="w-4 h-4" />
                  <span>
                    Wrong Answer ({submitResult.passed}/{submitResult.total} Passed)
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-danger/10 text-danger font-bold text-sm px-3 py-1 rounded-full border border-danger/50">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{submitResult.verdict === "timeout" ? "Time Limit Exceeded" : "Execution Error"}</span>
                </div>
              )
            ) : runResult?.success ? (
              <div className="flex items-center gap-2 bg-accent text-on-accent font-bold text-sm px-3 py-1 rounded-full border border-accent">
                <CheckCircle2 className="w-4 h-4" />
                <span>Sample Query Executed Successfully</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-danger/10 text-danger font-bold text-sm px-3 py-1 rounded-full border border-danger/50">
                <AlertTriangle className="w-4 h-4" />
                <span>Query Error</span>
              </div>
            )}
          </div>

          {/* Metrics: Runtime & XP */}
          <div className="flex items-center gap-3 text-xs text-text-muted">
            {isSubmit && submitResult.xpAwarded > 0 && (
              <span className="flex items-center gap-1 font-bold bg-gold text-on-gold border border-gold px-2.5 py-0.5 rounded-full">
                <Award className="w-3.5 h-3.5" />
                +{submitResult.xpAwarded} XP
              </span>
            )}

            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-text-muted" />
              <span>
                {isSubmit
                  ? `${submitResult.runtimeMs}ms`
                  : `${runResult?.executionTimeMs || 0}ms`}
              </span>
            </span>

            {!isSubmit && runResult?.success && (
              <span className="flex items-center gap-1">
                <Table className="w-3.5 h-3.5 text-text-muted" />
                <span>{runResult.rowCount} rows</span>
              </span>
            )}

            {isSubmit && allTestsPassedOnSubmit && (
              nextQuestion ? (
                <Link
                  href={`/practice/${nextQuestion.slug}`}
                  data-testid="results-next-problem-btn"
                  title={`Next problem: ${numberPrefix}${nextQuestion.problemNumber} ${nextQuestion.title}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent text-on-accent font-semibold text-xs border border-accent hover:opacity-90 transition-opacity focus-ring"
                >
                  <span>Next Problem</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <Link
                  href={isInterview ? "/interview" : "/curriculum"}
                  data-testid={isInterview ? "results-interview-complete-btn" : "results-curriculum-complete-btn"}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent text-on-accent font-semibold text-xs border border-accent hover:opacity-90 transition-opacity focus-ring"
                >
                  <span>{isInterview ? "Back to Interview" : "Back to Curriculum"}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )
            )}
          </div>
        </div>

        {/* Error message card */}
        {isError && (
          <div className="mt-3 p-3 rounded-lg bg-danger/10 border border-danger/40 text-fg text-xs font-mono">
            <div className="font-bold text-danger mb-1">Error: {errorCode || "QUERY_ERROR"}</div>
            <div>{errorMessage || "Query failed to run."}</div>
          </div>
        )}

        {/* Incorrect message for hidden or execution-plan failure */}
        {isIncorrect && submitResult.message && (
          <div className="mt-3 p-3 rounded-lg bg-danger/10 border border-danger/40 text-fg text-xs">
            {submitResult.planFeedback && !submitResult.planFeedback.passed ? (
              <div className="space-y-1">
                <div className="font-semibold text-danger">Execution Plan Check Failed</div>
                <ul className="list-disc list-inside space-y-0.5">
                  {submitResult.planFeedback.failures.map((failure, idx) => (
                    <li key={idx}>{failure}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <>
                {submitResult.message}. Your query passed the public sample tests, but returned different results or failed an edge condition on hidden test cases.
              </>
            )}
          </div>
        )}

        {/* Execution plan summary when planCheck ran */}
        {isSubmit && submitResult.planFeedback && (
          <div className="mt-3 p-3 rounded-lg bg-surface border border-border text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-fg">EXPLAIN Plan Summary (Sample)</span>
              <span className="text-text-muted font-mono">
                Rows examined: {submitResult.planFeedback.summary.totalRowsExamined}
                {submitResult.planFeedback.summary.hasFilesort ? " · Using filesort" : ""}
                {submitResult.planFeedback.summary.hasTemporaryTable ? " · Using temporary" : ""}
              </span>
            </div>
            {submitResult.planFeedback.summary.tables.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {submitResult.planFeedback.summary.tables.map((t, idx) => (
                  <span
                    key={`${t.tableName}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-raised border border-border font-mono text-[11px]"
                  >
                    <strong>{t.tableName}</strong>: {t.accessType}
                    {t.key ? ` (${t.key})` : ""}
                    {t.usingIndex ? " [covering]" : ""}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-3 border-b border-border bg-surface-raised text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("output")}
          className={`px-3 py-2 border-b-2 font-medium transition-colors ${
            activeTab === "output"
              ? "border-accent text-accent-ink"
              : "border-transparent text-text-muted hover:text-text"
          }`}
        >
          Query Output
        </button>

        {isSubmit && (
          <button
            type="button"
            onClick={() => setActiveTab("testcases")}
            className={`px-3 py-2 border-b-2 font-medium transition-colors ${
              activeTab === "testcases"
                ? "border-accent text-accent-ink"
                : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            Test Cases ({submitResult.passed}/{submitResult.total})
          </button>
        )}

        {isSubmit && submitResult.sampleDiff && (
          <button
            type="button"
            onClick={() => setActiveTab("diff")}
            className={`px-3 py-2 border-b-2 font-medium transition-colors ${
              activeTab === "diff"
                ? "border-accent text-accent-ink"
                : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            Sample Diff View
          </button>
        )}
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-auto p-4">
        {activeTab === "output" && (
          <div>
            {runResult?.success && runResult.columns && runResult.rows ? (
              runResult.rows.length === 0 ? (
                <div className="p-4 text-center text-xs text-text-muted">
                  Query executed successfully with 0 rows.
                </div>
              ) : (
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-left text-xs font-mono border-collapse">
                    <thead className="bg-surface-raised text-text-muted border-b border-border">
                      <tr>
                        {runResult.columns.map((col, idx) => (
                          <th key={idx} className="px-3 py-2 font-semibold">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {runResult.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="dd-row-in hover:bg-surface-raised"
                          style={{ "--row-i": rIdx } as React.CSSProperties}
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-1.5 whitespace-nowrap">
                              {cell === null ? (
                                <span className="text-text-muted italic">NULL</span>
                              ) : (
                                String(cell)
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : isSubmit && isCorrect ? (
              <div className="p-4 text-center text-xs text-text-muted">
                All test cases passed cleanly! Your query solution has been saved.
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-text-muted">
                Run your query to preview sample rows here.
              </div>
            )}
          </div>
        )}

        {activeTab === "testcases" && isSubmit && (
          <div className="space-y-3">
            {/* Test 1: Sample */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-surface-raised">
              <div className="flex items-center gap-2 text-xs">
                {submitResult.passed >= 1 ? (
                  <CheckCircle2 className="w-4 h-4 text-green" />
                ) : (
                  <XCircle className="w-4 h-4 text-danger" />
                )}
                <span className="font-medium">Test 1: Public Sample Dataset</span>
              </div>
              <span className="text-xs text-text-muted">
                {submitResult.passed >= 1 ? "Passed" : "Failed"}
              </span>
            </div>

            {/* Test 2: Hidden 1 */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-surface-raised">
              <div className="flex items-center gap-2 text-xs">
                {submitResult.passed >= 2 ? (
                  <CheckCircle2 className="w-4 h-4 text-green" />
                ) : submitResult.passed === 1 ? (
                  <XCircle className="w-4 h-4 text-danger" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-line-ctl inline-block" />
                )}
                <span className="font-medium">Test 2: Hidden Edge Dataset 1</span>
              </div>
              <span className="text-xs text-text-muted">
                {submitResult.passed >= 2
                  ? "Passed"
                  : submitResult.passed === 1
                  ? "Failed"
                  : "Skipped"}
              </span>
            </div>

            {/* Test 3: Hidden 2 */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-surface-raised">
              <div className="flex items-center gap-2 text-xs">
                {submitResult.passed === 3 ? (
                  <CheckCircle2 className="w-4 h-4 text-green" />
                ) : submitResult.passed === 2 ? (
                  <XCircle className="w-4 h-4 text-danger" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-line-ctl inline-block" />
                )}
                <span className="font-medium">Test 3: Hidden Edge Dataset 2</span>
              </div>
              <span className="text-xs text-text-muted">
                {submitResult.passed === 3
                  ? "Passed"
                  : submitResult.passed === 2
                  ? "Failed"
                  : "Skipped"}
              </span>
            </div>
          </div>
        )}

        {activeTab === "diff" && isSubmit && submitResult.sampleDiff && (
          <div className="space-y-4">
            {submitResult.sampleDiff.reason && (
              <div className="p-3 rounded-lg bg-surface-raised border border-accent/40 text-text text-xs">
                <strong>Mismatch reason:</strong> {submitResult.sampleDiff.reason}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="font-semibold text-xs text-text-muted mb-2">
                  Expected Result (Sample) ({submitResult.sampleDiff.expectedRowCount} rows)
                </div>
                <div className="overflow-x-auto border border-border rounded-lg max-h-60">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead className="bg-surface-raised text-text-muted border-b border-border">
                      <tr>
                        {submitResult.sampleDiff.expectedColumns.map((col, idx) => (
                          <th key={idx} className="px-2.5 py-1.5 text-left">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {submitResult.sampleDiff.expectedRows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-2.5 py-1 text-accent-ink">
                              {cell === null ? "NULL" : String(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="font-semibold text-xs text-text-muted mb-2">
                  Your Query Output ({submitResult.sampleDiff.actualRowCount} rows)
                </div>
                <div className="overflow-x-auto border border-border rounded-lg max-h-60">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead className="bg-surface-raised text-text-muted border-b border-border">
                      <tr>
                        {submitResult.sampleDiff.actualColumns.map((col, idx) => (
                          <th key={idx} className="px-2.5 py-1.5 text-left">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {submitResult.sampleDiff.actualRows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-2.5 py-1 text-accent-ink">
                              {cell === null ? "NULL" : String(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
