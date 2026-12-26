import { Question } from "@/server/curriculum/catalog";
import { compareResults } from "./comparator";
import { evaluatePlanCheck, type PlanCheckFeedback } from "./explain";
import { runExplainQuery, runJudgeQuery } from "./runner";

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
  planFeedback?: PlanCheckFeedback;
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
  const total = question.planCheck ? 4 : 3;
  let maxRuntimeMs = 0;

  // 1. Test against sample
  // Each query uses its own read-only connection. Drain both before advancing
  // or releasing the submission slot, including when either query fails.
  const evaluate = (variant: "sample" | "hidden1" | "hidden2") =>
    Promise.allSettled([
      runJudgeQuery(question.dataset, variant, studentQuery),
      runJudgeQuery(question.dataset, variant, question.referenceQuery),
    ]);
  const [student, reference] = await evaluate("sample");
  if (student.status === "rejected") {
    const errorObj = student.reason as { code?: string; message?: string };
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

  if (reference.status === "rejected") throw reference.reason;
  const sampleStudentResult = student.value;
  const sampleRefResult = reference.value;
  maxRuntimeMs = sampleStudentResult.executionTimeMs;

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
    const [submission, expected] = await evaluate("hidden1");
    if (submission.status === "rejected") throw submission.reason;
    const hidden1StudentResult = submission.value;
    maxRuntimeMs = Math.max(maxRuntimeMs, hidden1StudentResult.executionTimeMs);
    if (expected.status === "rejected") throw expected.reason;
    const hidden1RefResult = expected.value;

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
    const [submission, expected] = await evaluate("hidden2");
    if (submission.status === "rejected") throw submission.reason;
    const hidden2StudentResult = submission.value;
    maxRuntimeMs = Math.max(maxRuntimeMs, hidden2StudentResult.executionTimeMs);
    if (expected.status === "rejected") throw expected.reason;
    const hidden2RefResult = expected.value;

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

  // 4. Optional EXPLAIN FORMAT=JSON execution-plan check (evaluated strictly on sample)
  if (question.planCheck) {
    try {
      const planSummary = await runExplainQuery(question.dataset, "sample", studentQuery);
      const planFeedback = evaluatePlanCheck(planSummary, question.planCheck);
      if (!planFeedback.passed) {
        return {
          verdict: "incorrect",
          passed: 3,
          total,
          runtimeMs: maxRuntimeMs,
          planFeedback,
          message: `Execution plan check failed: ${planFeedback.failures[0]}`,
        };
      }
      return {
        verdict: "correct",
        passed: 4,
        total,
        runtimeMs: maxRuntimeMs,
        planFeedback,
      };
    } catch {
      return {
        verdict: "incorrect",
        passed: 3,
        total,
        runtimeMs: maxRuntimeMs,
        message: "Execution plan check could not be completed.",
      };
    }
  }

  // All 3 passed!
  return {
    verdict: "correct",
    passed: 3,
    total,
    runtimeMs: maxRuntimeMs,
  };
}
