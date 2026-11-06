import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { POST as runHandler } from "@/app/api/questions/[slug]/run/route";
import { POST as submitHandler } from "@/app/api/questions/[slug]/submit/route";
import { POST as hintHandler } from "@/app/api/questions/[slug]/hints/[n]/route";
import { POST as solutionHandler } from "@/app/api/questions/[slug]/solution/route";
import { GET as solutionsHandler } from "@/app/api/solutions/route";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";

async function createTestUser() {
  const userId = crypto.randomUUID();
  const pool = getAppPool();
  const now = new Date();
  const nowFormatted = formatUtcDateTime(now);
  const email = `testuser_${Date.now()}_${Math.random().toString(36).substring(7)}@example.com`;
  const username = `u_${Date.now().toString(36)}`;

  await pool.query(
    `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'hash123', 'Test User', 'user', 'UTC', ?, ?)`,
    [userId, email, email.toLowerCase(), username, username.toLowerCase(), nowFormatted, nowFormatted]
  );

  const session = await createSession(userId, "test-agent");
  return { userId, sessionToken: session.token };
}

describe("Practice API Routes (Section 8 & 9)", () => {
  it("POST /api/questions/[slug]/run: guest can run valid SELECT query", async () => {
    const req = new Request("http://localhost:3000/api/questions/select-all-departments/run", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        query: "SELECT department_id, name FROM departments ORDER BY department_id ASC",
      }),
    });

    const res = await runHandler(req, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.columns).toEqual(["department_id", "name"]);
    expect(data.rows.length).toBeGreaterThan(0);
    expect(data.rowCount).toBeGreaterThan(0);
  });

  it("POST /api/questions/[slug]/run: returns friendly error on syntax error", async () => {
    const req = new Request("http://localhost:3000/api/questions/select-all-departments/run", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        query: "SELEKT department_id FROM departments",
      }),
    });

    const res = await runHandler(req, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.error.code).toBe("SYNTAX_ERROR");
  });

  it("POST /api/questions/[slug]/submit: returns 401 AUTH_REQUIRED for unauthenticated guest", async () => {
    const submissionId = crypto.randomUUID();
    const req = new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        query: "SELECT * FROM departments",
        submissionId,
      }),
    });

    const res = await submitHandler(req, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toBe("AUTH_REQUIRED");
  });

  it("POST /api/questions/[slug]/submit: authenticated user gets verdict, XP, and idempotency protection", async () => {
    const { sessionToken } = await createTestUser();
    const submissionId = crypto.randomUUID();

    const req = new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
      body: JSON.stringify({
        query: "SELECT department_id, name FROM departments ORDER BY department_id ASC;",
        submissionId,
      }),
    });

    const res = await submitHandler(req, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.verdict).toBe("correct");
    expect(data.passed).toBe(3);
    expect(data.total).toBe(3);
    expect(data.xpAwarded).toBe(20); // Easy base XP
    expect(data.solutionSaved).toBe(true);

    // Resubmit with exact same submissionId (Idempotency replay)
    const replayReq = new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
      body: JSON.stringify({
        query: "SELECT department_id, name FROM departments ORDER BY department_id ASC;",
        submissionId,
      }),
    });

    const replayRes = await submitHandler(replayReq, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(replayRes.status).toBe(200);
    const replayData = await replayRes.json();
    expect(replayData.idempotentReplay).toBe(true);
    expect(replayData.xpAwarded).toBe(0); // Zero duplicate XP!
  });

  it("POST /api/questions/[slug]/hints/[n] and /solution: unlocks hints and reveals solution with penalties", async () => {
    const { sessionToken } = await createTestUser();

    // Unlock hint 1
    const hintReq = new Request("http://localhost:3000/api/questions/select-all-departments/hints/1", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
    });

    const hintRes = await hintHandler(hintReq, {
      params: Promise.resolve({ slug: "select-all-departments", n: "1" }),
    });

    expect(hintRes.status).toBe(200);
    const hintData = await hintRes.json();
    expect(hintData.hintsUsed).toBe(1);
    expect(hintData.xpPenaltyPercent).toBe(20);
    expect(typeof hintData.hint).toBe("string");

    // Reveal solution
    const solReq = new Request("http://localhost:3000/api/questions/select-all-departments/solution", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
      body: JSON.stringify({ confirm: true }),
    });

    const solRes = await solutionHandler(solReq, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(solRes.status).toBe(200);
    const solData = await solRes.json();
    expect(solData.solutionViewed).toBe(true);
    expect(solData.referenceQuery).toBeDefined();
    expect(solData.solutionExplanation).toBeDefined();
  });

  it("GET /api/solutions: retrieves user's saved solutions list", async () => {
    const { sessionToken } = await createTestUser();

    // Submit a solution first
    const submissionId = crypto.randomUUID();
    const submitReq = new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
      body: JSON.stringify({
        query: "SELECT department_id, name FROM departments ORDER BY department_id ASC;",
        submissionId,
      }),
    });
    await submitHandler(submitReq, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    // Now query GET /api/solutions
    const req = new Request("http://localhost:3000/api/solutions?page=1&pageSize=10", {
      method: "GET",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
    });

    const res = await solutionsHandler(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.total).toBe(1);
    expect(data.solutions.length).toBe(1);
    expect(data.solutions[0].questionId).toBe("select-all-departments");
    expect(data.solutions[0].lastSolvedQuery).toContain("SELECT");
  });
});
