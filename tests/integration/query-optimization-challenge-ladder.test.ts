import { describe, expect, it } from "vitest";
import { getQuestion } from "@/server/curriculum/catalog";
import { compareResults } from "@/server/judge/comparator";
import { judgeSubmission } from "@/server/judge/judge";
import { runJudgeQuery } from "@/server/judge/runner";
import breakers from "../fixtures/query-optimization-challenge-breakers.json";

const variants = ["sample", "hidden1", "hidden2"] as const;

describe("Query optimization challenge ladder", () => {
  it.each(breakers.result)("$slug rejects a query that $mistake", async ({ slug, sql }) => {
    const question = getQuestion(slug);
    if (!question) throw new Error(`Missing challenge: ${slug}`);

    const verdict = await judgeSubmission(question, sql);
    expect(verdict.verdict).toBe("incorrect");

    // Require a result mismatch on the first rejected variant. A query error
    // or plan rejection alone cannot satisfy a result breaker.
    const variant = variants[verdict.passed];
    expect(variant).toBeDefined();
    const [actual, expected] = await Promise.all([
      runJudgeQuery(question.dataset, variant, sql),
      runJudgeQuery(question.dataset, variant, question.referenceQuery),
    ]);
    expect(compareResults(actual, expected, question.compare).matches).toBe(false);
  });

  it.each(breakers.plan)("$slug rejects a result-equivalent query that $mistake", async ({ slug, sql }) => {
    const question = getQuestion(slug);
    if (!question?.planCheck) throw new Error(`Missing plan check: ${slug}`);

    const reference = await judgeSubmission(question, question.referenceQuery);
    expect(reference).toMatchObject({ verdict: "correct", passed: 4, total: 4 });

    const verdict = await judgeSubmission(question, sql);
    expect(verdict).toMatchObject({
      verdict: "incorrect",
      passed: 3,
      total: 4,
      planFeedback: { passed: false },
    });
    expect(verdict.planFeedback?.failures.length).toBeGreaterThan(0);
  });
});
