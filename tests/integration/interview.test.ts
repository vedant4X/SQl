import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { GET as questionHandler } from "@/app/api/questions/[slug]/route";
import { POST as runHandler } from "@/app/api/questions/[slug]/run/route";
import { POST as submitHandler } from "@/app/api/questions/[slug]/submit/route";
import { POST as unlockHint, GET as readHint } from "@/app/api/questions/[slug]/hints/[n]/route";
import { POST as unlockSolution, GET as readSolution } from "@/app/api/questions/[slug]/solution/route";
import { POST as saveHandler } from "@/app/api/questions/[slug]/save/route";
import { GET as solutionsHandler } from "@/app/api/solutions/route";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getInterviewQuestions, getQuestion } from "@/server/curriculum/catalog";
import { getUserDashboardData } from "@/server/dashboard/stats";
import { getAppPool } from "@/server/db/pools";
import shortcuts from "../fixtures/interview-shortcuts.json";

const origin = "http://localhost:3000";
const testUsers: string[] = [];
const sessions = new Map<number, string>();

async function createTestUser() {
  const id = randomUUID();
  const email = "iv_" + id + "@example.com";
  await getAppPool().query(
    "INSERT INTO users (id, email, email_normalized, display_name, role, timezone, created_at, updated_at) VALUES (?, ?, ?, 'Interview Tester', 'user', 'UTC', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))",
    [id, email, email]
  );
  testUsers.push(id);
  const { token } = await createSession(id, "interview-integration");
  return { id, token };
}

function request(path: string, token?: string, body?: object) {
  const headers = new Headers({ origin });
  if (token) headers.set("cookie", SESSION_COOKIE_NAME + "=" + token);
  if (body) headers.set("content-type", "application/json");
  return new NextRequest(origin + "/api/" + path, {
    headers,
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  });
}

function context(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

const submit = (slug: string, token: string, query: string) =>
  submitHandler(request("questions/" + slug + "/submit", token, { query, submissionId: randomUUID() }), context(slug));

describe("Interview judge and progress", () => {
  beforeAll(async () => {
    for (const level of [1, 2, 3]) sessions.set(level, (await createTestUser()).token);
  });

  afterAll(async () => {
    for (const id of testUsers) {
      await getAppPool().query("DELETE FROM rate_limits WHERE `key` = ?", ["submit:user:" + id]);
      await getAppPool().query("DELETE FROM users WHERE id = ?", [id]);
    }
  });

  it.each(getInterviewQuestions())("accepts $slug across all variants and rejects its shortcut", async ({ slug, level }) => {
    const token = sessions.get(level)!;
    const question = getQuestion(slug)!;
    const accepted = await submit(slug, token, question.referenceQuery);
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toMatchObject({ verdict: "correct", passed: 3, total: 3 });

    const rejected = await submit(slug, token, shortcuts[slug as keyof typeof shortcuts]);
    expect(rejected.status).toBe(200);
    const result = await rejected.json();
    expect(result.verdict).toBe("incorrect");
    expect(result.passed).toBeLessThan(3);
    expect(result).not.toHaveProperty("referenceQuery");
    expect(result).not.toHaveProperty("hiddenRows");
    if (result.passed > 0) {
      expect(result).not.toHaveProperty("sampleDiff");
      expect(result.message).toMatch(/^Failed hidden test [12] of 2$/);
    }
  });

  it("runs a public sample and exposes hints and solutions only after an authenticated unlock", async () => {
    const { token } = await createTestUser();
    const slug = "iv-tuition-credit-runner-up";
    const path = "questions/" + slug;
    const question = getQuestion(slug)!;
    const hintContext = (n: string) => ({ params: Promise.resolve({ slug, n }) });

    const publicResponse = await questionHandler(request(path), context(slug));
    expect(publicResponse.status).toBe(200);
    const publicBody = await publicResponse.text();
    expect(publicBody).not.toMatch(/referenceQuery|solutionExplanation|hidden1|hidden2/);
    for (const hint of question.hints) expect(publicBody).not.toContain(hint);

    const sample = await runHandler(request(path + "/run", undefined, { query: question.referenceQuery }), context(slug));
    expect(sample.status).toBe(200);
    expect(await sample.json()).toMatchObject({ success: true, columns: ["second_credits"], rows: [[3]] });

    expect((await readHint(request(path + "/hints/1"), hintContext("1"))).status).toBe(401);
    expect((await readSolution(request(path + "/solution"), context(slug))).status).toBe(401);
    expect((await readHint(request(path + "/hints/1", token), hintContext("1"))).status).toBe(403);
    expect((await readSolution(request(path + "/solution", token), context(slug))).status).toBe(403);

    for (const n of ["1", "2"]) {
      expect((await unlockHint(request(path + "/hints/" + n, token, {}), hintContext(n))).status).toBe(200);
    }
    for (const n of ["1", "2"]) {
      const response = await readHint(request(path + "/hints/" + n, token), hintContext(n));
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(await response.json()).toEqual({ hint: question.hints[Number(n) - 1], hintsUsed: 2 });
    }
    expect((await readHint(request(path + "/hints/3", token), hintContext("3"))).status).toBe(403);
    expect((await unlockSolution(request(path + "/solution", token, {}), context(slug))).status).toBe(400);
    expect((await unlockSolution(request(path + "/solution", token, { confirm: true }), context(slug))).status).toBe(200);
    const reread = await readSolution(request(path + "/solution", token), context(slug));
    expect(reread.headers.get("cache-control")).toContain("no-store");
    expect(await reread.json()).toMatchObject({
      referenceQuery: question.referenceQuery,
      solutionExplanation: question.solutionExplanation,
    });
  });

  it("counts interview and curriculum solves separately and names saved and solved interview patterns", async () => {
    const { id, token } = await createTestUser();
    const slug = "iv-tuition-credit-runner-up";
    expect((await submit(slug, token, getQuestion(slug)!.referenceQuery)).status).toBe(200);
    expect((await submit("select-all-departments", token, getQuestion("select-all-departments")!.referenceQuery)).status).toBe(200);
    expect((await saveHandler(request("questions/" + slug + "/save", token, {}), context(slug))).status).toBe(200);

    const dashboard = await getUserDashboardData(id, "UTC");
    expect(dashboard).toMatchObject({ solvedCount: 1, totalQuestions: 480, interviewSolvedCount: 1, interviewTotalQuestions: 36 });
    expect(dashboard.savedQuestions[0]).toMatchObject({ slug, topicTitle: "Nth highest value" });
    const response = await solutionsHandler(request("solutions", token));
    expect((await response.json()).solutions).toContainEqual(expect.objectContaining({ questionId: slug, topicTitle: "Nth highest value" }));
  });
});
