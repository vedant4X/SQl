import { describe, expect, it } from "vitest";
import { getQuestion } from "@/server/curriculum/catalog";
import { compareResults } from "@/server/judge/comparator";
import { judgeSubmission } from "@/server/judge/judge";
import { runJudgeQuery } from "@/server/judge/runner";
import breakers from "../fixtures/offset-aggregate-windows-challenge-breakers.json";

const variants = ["sample", "hidden1", "hidden2"] as const;

describe("Offset and aggregate windows challenge ladder", () => {
  it.each(breakers)("$slug rejects a query that $mistake", async ({ slug, sql }) => {
    const question = getQuestion(slug);
    if (!question) throw new Error(`Missing challenge: ${slug}`);

    const verdict = await judgeSubmission(question, sql);
    expect(verdict.verdict).toBe("incorrect");

    // A hidden query error can also yield an incorrect verdict. Require an
    // actual result mismatch on the first rejected variant.
    const variant = variants[verdict.passed];
    const [actual, expected] = await Promise.all([
      runJudgeQuery(question.dataset, variant, sql),
      runJudgeQuery(question.dataset, variant, question.referenceQuery),
    ]);
    expect(compareResults(actual, expected, question.compare).matches).toBe(false);
  });
});
