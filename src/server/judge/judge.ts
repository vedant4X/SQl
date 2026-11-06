import { Question } from "@/server/curriculum/catalog";
import { compareResults } from "./comparator";
import { runJudgeQuery } from "./runner";

export interface SampleDiff {
  reason?: string;
  actualColumns: string[];
  expectedColumns: string[];
  actualRows: unknown[][];
  expectedRows: unknown[][];
  actualRowCount: number;
  expectedRowCount: number;
}

export interface JudgeResult {
  verdict: "correct" | "incorrect" | "error" | "timeout";
  passed: number;
  total: number;
  runtimeMs: number;
  sampleDiff?: SampleDiff;
  error?: {
    code: string;
    message: string;
  };
  message?: string;
}

/**
 * Evaluates a student's SQL query against a question across all 3 variants:
 * 1. sample (public dataset)
 * 2. hidden1 (private edge dataset 1)
 * 3. hidden2 (private edge dataset 2)
 *
 * CRITICAL SECURITY INVARIANT:
 * - Hidden datasets data, row counts, and schema details MUST NEVER be returned.
 * - Only sample dataset diffs (max 20 rows) are ever exposed on failure.
 */
export async function judgeSubmission(
  question: Question,
  studentQuery: string
): Promise<JudgeResult> {
  const total = 3;
  let maxRuntimeMs = 0;

  // 1. Test against sample
  let sampleStudentResult;
  try {
    sampleStudentResult = await runJudgeQuery(
      question.dataset,
      "sample",
      studentQuery
    );
  } catch (err: unknown) {
    const errorObj = err as { code?: string; message?: string };
    const isTimeout = errorObj.code === "TIMEOUT";
    return {
      verdict: isTimeout ? "timeout" : "error",
      passed: 0,
      total,
      runtimeMs: 0,
      error: {
        code: errorObj.code || "QUERY_ERROR",
        message: errorObj.message || "Query failed to execute.",
      },
    };
  }

  maxRuntimeMs = Math.max(maxRuntimeMs, sampleStudentResult.executionTimeMs);

  const sampleRefResult = await runJudgeQuery(
    question.dataset,
    "sample",
    question.referenceQuery
  );

  const sampleComparison = compareResults(
    sampleStudentResult,
    sampleRefResult,
    question.compare
  );

  if (!sampleComparison.matches) {
    return {
      verdict: "incorrect",
      passed: 0,
      total,
      runtimeMs: maxRuntimeMs,
      sampleDiff: {
        reason: sampleComparison.reason,
        actualColumns: sampleStudentResult.columns,
        expectedColumns: sampleRefResult.columns,
        actualRows: sampleStudentResult.rows.slice(0, 20),
        expectedRows: sampleRefResult.rows.slice(0, 20),
        actualRowCount: sampleStudentResult.rowCount,
        expectedRowCount: sampleRefResult.rowCount,
      },
    };
  }

  // 2. Test against hidden1
  try {
    const hidden1StudentResult = await runJudgeQuery(
      question.dataset,
      "hidden1",
      studentQuery
    );
    maxRuntimeMs = Math.max(maxRuntimeMs, hidden1StudentResult.executionTimeMs);

    const hidden1RefResult = await runJudgeQuery(
      question.dataset,
      "hidden1",
      question.referenceQuery
    );

    const hidden1Comparison = compareResults(
      hidden1StudentResult,
      hidden1RefResult,
      question.compare
    );

    if (!hidden1Comparison.matches) {
      return {
        verdict: "incorrect",
        passed: 1,
        total,
        runtimeMs: maxRuntimeMs,
        message: "Failed hidden test 1 of 2",
      };
    }
  } catch (err: unknown) {
    const errorObj = err as { code?: string };
    return {
      verdict: errorObj.code === "TIMEOUT" ? "timeout" : "incorrect",
      passed: 1,
      total,
      runtimeMs: maxRuntimeMs,
      message: "Failed hidden test 1 of 2",
    };
  }

  // 3. Test against hidden2
  try {
    const hidden2StudentResult = await runJudgeQuery(
      question.dataset,
      "hidden2",
      studentQuery
    );
    maxRuntimeMs = Math.max(maxRuntimeMs, hidden2StudentResult.executionTimeMs);

    const hidden2RefResult = await runJudgeQuery(
      question.dataset,
      "hidden2",
      question.referenceQuery
    );

    const hidden2Comparison = compareResults(
      hidden2StudentResult,
      hidden2RefResult,
      question.compare
    );

    if (!hidden2Comparison.matches) {
      return {
        verdict: "incorrect",
        passed: 2,
        total,
        runtimeMs: maxRuntimeMs,
        message: "Failed hidden test 2 of 2",
      };
    }
  } catch (err: unknown) {
    const errorObj = err as { code?: string };
    return {
      verdict: errorObj.code === "TIMEOUT" ? "timeout" : "incorrect",
      passed: 2,
      total,
      runtimeMs: maxRuntimeMs,
      message: "Failed hidden test 2 of 2",
    };
  }

  // All 3 passed!
  return {
    verdict: "correct",
    passed: 3,
    total,
    runtimeMs: maxRuntimeMs,
  };
}
