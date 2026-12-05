import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { POST as runHandler } from "@/app/api/questions/[slug]/run/route";
import { POST as submitHandler } from "@/app/api/questions/[slug]/submit/route";
import { POST as hintHandler } from "@/app/api/questions/[slug]/hints/[n]/route";
import { POST as solutionHandler } from "@/app/api/questions/[slug]/solution/route";
import { GET as solutionsHandler } from "@/app/api/solutions/route";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { GUEST_COOKIE_NAME } from "@/server/auth/guest";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import type { RowDataPacket } from "mysql2";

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

  it("POST /api/questions/[slug]/run: tracks guest rate limit using GUEST_COOKIE_NAME (guest_id)", async () => {
    const guestUuid = crypto.randomUUID();
    const pool = getAppPool();

    try {
      const req = new Request("http://localhost:3000/api/questions/select-all-departments/run", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${GUEST_COOKIE_NAME}=${guestUuid}`,
        },
        body: JSON.stringify({
          query: "SELECT department_id, name FROM departments ORDER BY department_id ASC",
        }),
      });

      const res = await runHandler(req, {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(200);

      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT `key`, count FROM rate_limits WHERE `key` = ?",
        [`run:guest:${guestUuid}`]
      );
      expect(rows.length).toBe(1);
      expect(rows[0].count).toBe(1);
    } finally {
      await pool.query("DELETE FROM rate_limits WHERE `key` = ?", [`run:guest:${guestUuid}`]);
    }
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

  it("POST /api/questions/[slug]/submit: concurrent submits (distinct and identical submissionIds) award XP at most once", async () => {
    const { userId, sessionToken } = await createTestUser();
    const pool = getAppPool();

    const sharedId = crypto.randomUUID();
    const distinctIds = [sharedId, sharedId, crypto.randomUUID(), crypto.randomUUID()];

    const responses = await Promise.all(
      distinctIds.map((submissionId) =>
        submitHandler(
          new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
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
          }),
          { params: Promise.resolve({ slug: "select-all-departments" }) }
        )
      )
    );

    const payloads = await Promise.all(
      responses.map(async (r) => {
        expect(r.status).toBe(200);
        return r.json();
      })
    );

    const totalReturnedXp = payloads.reduce((sum, p) => sum + (p.xpAwarded || 0), 0);
    expect(totalReturnedXp).toBe(20);

    const [xpRows] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS totalXp FROM xp_events WHERE user_id = ? AND question_id = ?",
      [userId, "select-all-departments"]
    );
    expect(Number(xpRows[0].cnt)).toBe(1);
    expect(Number(xpRows[0].totalXp)).toBe(20);
  });

  it("POST /api/questions/[slug]/submit: applies hint penalties, solution=0 XP penalty, and preserves last correct query", async () => {
    const { userId, sessionToken } = await createTestUser();
    const pool = getAppPool();

    // 1. Unlock 2 hints on easy question (20 * 0.6 = 12 XP)
    for (const n of ["1", "2"]) {
      const hRes = await hintHandler(
        new Request(`http://localhost:3000/api/questions/select-all-departments/hints/${n}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
          },
        }),
        { params: Promise.resolve({ slug: "select-all-departments", n }) }
      );
      expect(hRes.status).toBe(200);
    }

    const query1 = "SELECT department_id, name FROM departments;";
    const sub1 = await submitHandler(
      new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
        body: JSON.stringify({ query: query1, submissionId: crypto.randomUUID() }),
      }),
      { params: Promise.resolve({ slug: "select-all-departments" }) }
    );
    const data1 = await sub1.json();
    expect(data1.verdict).toBe("correct");
    expect(data1.xpAwarded).toBe(12);

    // 2. Subsequent incorrect submission does NOT overwrite last_solved_query
    const subWrong = await submitHandler(
      new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
        body: JSON.stringify({
          query: "SELECT department_id FROM departments;",
          submissionId: crypto.randomUUID(),
        }),
      }),
      { params: Promise.resolve({ slug: "select-all-departments" }) }
    );
    expect((await subWrong.json()).verdict).toBe("incorrect");

    const [progAfterWrong] = await pool.query<RowDataPacket[]>(
      "SELECT last_solved_query FROM question_progress WHERE user_id = ? AND question_id = ?",
      [userId, "select-all-departments"]
    );
    expect(progAfterWrong[0].last_solved_query).toBe(query1);

    // 3. Subsequent correct submission updates last_solved_query & user_drafts, awards 0 extra XP
    const query2 = "SELECT name, department_id FROM departments ORDER BY department_id DESC;";
    const sub2 = await submitHandler(
      new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
        body: JSON.stringify({ query: query2, submissionId: crypto.randomUUID() }),
      }),
      { params: Promise.resolve({ slug: "select-all-departments" }) }
    );
    const data2 = await sub2.json();
    expect(data2.verdict).toBe("correct");
    expect(data2.xpAwarded).toBe(0);

    const [progAfterUpdate] = await pool.query<RowDataPacket[]>(
      "SELECT last_solved_query FROM question_progress WHERE user_id = ? AND question_id = ?",
      [userId, "select-all-departments"]
    );
    expect(progAfterUpdate[0].last_solved_query).toBe(query2);

    const [draftRows] = await pool.query<RowDataPacket[]>(
      "SELECT draft_text FROM user_drafts WHERE user_id = ? AND question_id = ?",
      [userId, "select-all-departments"]
    );
    expect(draftRows[0].draft_text).toBe(query2);

    // 4. Viewing solution before solving another question sets XP award to 0
    const solViewRes = await solutionHandler(
      new Request("http://localhost:3000/api/questions/select-all-departments/solution", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
        body: JSON.stringify({ confirm: true }),
      }),
      { params: Promise.resolve({ slug: "select-all-departments" }) }
    );
    expect(solViewRes.status).toBe(200);

    // Unlock solution on a fresh question then submit correct query -> 0 XP
    await solutionHandler(
      new Request("http://localhost:3000/api/questions/select-employee-names/solution", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
        body: JSON.stringify({ confirm: true }),
      }),
      { params: Promise.resolve({ slug: "select-employee-names" }) }
    );

    const solSub = await submitHandler(
      new Request("http://localhost:3000/api/questions/select-employee-names/submit", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
        body: JSON.stringify({
          query: "SELECT first_name, last_name, hire_date FROM employees;",
          submissionId: crypto.randomUUID(),
        }),
      }),
      { params: Promise.resolve({ slug: "select-employee-names" }) }
    );
    const solSubData = await solSub.json();
    expect(solSubData.verdict).toBe("correct");
    expect(solSubData.xpAwarded).toBe(0);
  });
});
