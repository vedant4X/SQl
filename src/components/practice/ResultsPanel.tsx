"use client";

import React, { useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, Clock, Award, Table, Layers } from "lucide-react";
import { SampleDiff } from "@/server/judge/judge";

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
}

export function ResultsPanel({
  runResult,
  submitResult,
  lastAction,
}: ResultsPanelProps) {
  const [activeTab, setActiveTab] = useState<"output" | "testcases" | "diff">("output");

  if (!lastAction) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center text-foreground/50 border border-border rounded-xl bg-surface/50 h-full min-h-[160px]">
        <Layers className="w-8 h-8 mb-2 text-foreground/30" />
        <p className="text-sm font-medium">Ready to run</p>
        <p className="text-xs text-foreground/40 mt-1">
          Click <strong>Run</strong> to test query against the sample dataset or <strong>Submit</strong> to evaluate against all test cases.
        </p>
      </div>
    );
  }

  // Active status header
  const isSubmit = lastAction === "submit" && submitResult !== null;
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
    <div className="flex flex-col h-full bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
      {/* Result Status Header */}
      <div className="p-4 border-b border-border bg-surface-muted/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {isSubmit ? (
              isCorrect ? (
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Accepted (All 3 Tests Passed)</span>
                </div>
              ) : isIncorrect ? (
                <div className="flex items-center gap-2 text-amber-400 font-bold text-sm bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                  <XCircle className="w-4 h-4" />
                  <span>
                    Wrong Answer ({submitResult.passed}/{submitResult.total} Passed)
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-rose-400 font-bold text-sm bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/20">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{submitResult.verdict === "timeout" ? "Time Limit Exceeded" : "Execution Error"}</span>
                </div>
              )
            ) : runResult?.success ? (
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                <CheckCircle2 className="w-4 h-4" />
                <span>Sample Query Executed Successfully</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-rose-400 font-bold text-sm bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/20">
                <AlertTriangle className="w-4 h-4" />
                <span>Query Error</span>
              </div>
            )}
          </div>

          {/* Metrics: Runtime & XP */}
          <div className="flex items-center gap-3 text-xs text-foreground/70">
            {isSubmit && submitResult.xpAwarded > 0 && (
              <span className="flex items-center gap-1 font-bold text-primary-500 bg-primary-500/10 px-2 py-0.5 rounded">
                <Award className="w-3.5 h-3.5" />
                +{submitResult.xpAwarded} XP
              </span>
            )}

            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-foreground/50" />
              <span>
                {isSubmit
                  ? `${submitResult.runtimeMs}ms`
                  : `${runResult?.executionTimeMs || 0}ms`}
              </span>
            </span>

            {!isSubmit && runResult?.success && (
              <span className="flex items-center gap-1">
                <Table className="w-3.5 h-3.5 text-foreground/50" />
                <span>{runResult.rowCount} rows</span>
              </span>
            )}
          </div>
        </div>

        {/* Error message card */}
        {isError && (
          <div className="mt-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono">
            <div className="font-bold mb-1">Error: {errorCode || "QUERY_ERROR"}</div>
            <div>{errorMessage || "Query failed to run."}</div>
          </div>
        )}

        {/* Incorrect message for hidden failure */}
        {isIncorrect && submitResult.message && (
          <div className="mt-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
            {submitResult.message}. Your query passed the public sample tests, but returned different results or failed an edge condition on hidden test cases.
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-3 border-b border-border bg-surface-muted/30 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("output")}
          className={`px-3 py-2 border-b-2 font-medium transition-colors ${
            activeTab === "output"
              ? "border-primary-500 text-primary-500"
              : "border-transparent text-foreground/60 hover:text-foreground"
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
                ? "border-primary-500 text-primary-500"
                : "border-transparent text-foreground/60 hover:text-foreground"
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
                ? "border-primary-500 text-primary-500"
                : "border-transparent text-foreground/60 hover:text-foreground"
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
                <div className="p-4 text-center text-xs text-foreground/50">
                  Query executed successfully with 0 rows.
                </div>
              ) : (
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-left text-xs font-mono border-collapse">
                    <thead className="bg-surface-muted text-foreground/80 border-b border-border">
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
                        <tr key={rIdx} className="hover:bg-surface-muted/50">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-1.5 whitespace-nowrap">
                              {cell === null ? (
                                <span className="text-foreground/30 italic">NULL</span>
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
              <div className="p-4 text-center text-xs text-foreground/70">
                All test cases passed cleanly! Your query solution has been saved.
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-foreground/50">
                Run your query to preview sample rows here.
              </div>
            )}
          </div>
        )}

        {activeTab === "testcases" && isSubmit && (
          <div className="space-y-3">
            {/* Test 1: Sample */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-surface-muted/30">
              <div className="flex items-center gap-2 text-xs">
                {submitResult.passed >= 1 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400" />
                )}
                <span className="font-medium">Test 1: Public Sample Dataset</span>
              </div>
              <span className="text-xs text-foreground/50">
                {submitResult.passed >= 1 ? "Passed" : "Failed"}
              </span>
            </div>

            {/* Test 2: Hidden 1 */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-surface-muted/30">
              <div className="flex items-center gap-2 text-xs">
                {submitResult.passed >= 2 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : submitResult.passed === 1 ? (
                  <XCircle className="w-4 h-4 text-rose-400" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-foreground/30 inline-block" />
                )}
                <span className="font-medium">Test 2: Hidden Edge Dataset 1</span>
              </div>
              <span className="text-xs text-foreground/50">
                {submitResult.passed >= 2
                  ? "Passed"
                  : submitResult.passed === 1
                  ? "Failed"
                  : "Skipped"}
              </span>
            </div>

            {/* Test 3: Hidden 2 */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-surface-muted/30">
              <div className="flex items-center gap-2 text-xs">
                {submitResult.passed === 3 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : submitResult.passed === 2 ? (
                  <XCircle className="w-4 h-4 text-rose-400" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-foreground/30 inline-block" />
                )}
                <span className="font-medium">Test 3: Hidden Edge Dataset 2</span>
              </div>
              <span className="text-xs text-foreground/50">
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
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
                <strong>Mismatch reason:</strong> {submitResult.sampleDiff.reason}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="font-semibold text-xs text-foreground/80 mb-2">
                  Expected Result (Sample) ({submitResult.sampleDiff.expectedRowCount} rows)
                </div>
                <div className="overflow-x-auto border border-border rounded-lg max-h-60">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead className="bg-surface-muted text-foreground/80 border-b border-border">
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
                            <td key={cIdx} className="px-2.5 py-1 text-emerald-400">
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
                <div className="font-semibold text-xs text-foreground/80 mb-2">
                  Your Query Output ({submitResult.sampleDiff.actualRowCount} rows)
                </div>
                <div className="overflow-x-auto border border-border rounded-lg max-h-60">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead className="bg-surface-muted text-foreground/80 border-b border-border">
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
                            <td key={cIdx} className="px-2.5 py-1 text-rose-400">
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
