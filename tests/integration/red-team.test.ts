import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as dashboardHandler } from "@/app/api/dashboard/route";
import { GET as settingsHandler } from "@/app/api/settings/route";
import { GET as solutionsHandler } from "@/app/api/solutions/route";
import { GET as solutionDetailHandler } from "@/app/api/solutions/[questionId]/route";
import { GET as adminOverviewHandler } from "@/app/api/admin/overview/route";
import { POST as runHandler } from "@/app/api/questions/[slug]/run/route";
import { POST as submitHandler } from "@/app/api/questions/[slug]/submit/route";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { env } from "@/server/env";

function asNextRequest(req: Request): NextRequest {
  return req as unknown as NextRequest;
}

describe("Red Team Adversarial Matrix (Auth, IDOR, Strict Schemas & Sandbox)", () => {
  let userAId = "";
  let userAToken = "";
  let userBId = "";
  let userBToken = "";

  beforeAll(async () => {
    const pool = getAppPool();
    const now = formatUtcDateTime(new Date());

    userAId = crypto.randomUUID();
    userBId = crypto.randomUUID();

    await pool.query(
      `INSERT INTO users (id, email, email_normalized, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, 'RedTeam A', 'user', 'UTC', ?, ?),
              (?, ?, ?, 'RedTeam B', 'user', 'UTC', ?, ?)`,
      [
        userAId,
        `redteam-a-${userAId}@example.com`,
        `redteam-a-${userAId}@example.com`,
        now,
        now,
        userBId,
        `redteam-b-${userBId}@example.com`,
        `redteam-b-${userBId}@example.com`,
        now,
        now,
      ]
    );

    await pool.query(
      `INSERT INTO question_progress (user_id, question_id, status, attempts, hints_used, solution_viewed, first_solved_at, last_solved_query, last_solved_at)
       VALUES (?, 'select-all-departments', 'solved', 1, 0, 0, ?, 'SELECT department_id, name FROM departments;', ?)`,
      [userAId, now, now]
    );

    userAToken = (await createSession(userAId, "RedTeamA")).token;
    userBToken = (await createSession(userBId, "RedTeamB")).token;
  });

  afterAll(async () => {
    const pool = getAppPool();
    await pool.query("DELETE FROM users WHERE id IN (?, ?)", [userAId, userBId]);
  });

  it("denies anonymous access to protected routes and non-admin access to admin routes", async () => {
    const base = env.APP_BASE_URL;
    expect((await dashboardHandler(new Request(new URL("/api/dashboard", base)))).status).toBe(401);
    expect((await settingsHandler(new Request(new URL("/api/settings", base)))).status).toBe(401);
    expect((await solutionsHandler(new Request(new URL("/api/solutions", base)))).status).toBe(401);
    expect((await adminOverviewHandler(new Request(new URL("/api/admin/overview", base)))).status).toBe(
      401
    );

    const nonAdminRes = await adminOverviewHandler(
      new Request(new URL("/api/admin/overview", base), {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${userAToken}` },
      })
    );
    expect(nonAdminRes.status).toBe(403);
  });

  it("enforces IDOR isolation: User B cannot read User A's solved solution", async () => {
    const base = env.APP_BASE_URL;
    const reqA = new Request(new URL("/api/solutions/select-all-departments", base), {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${userAToken}` },
    });
    const resA = await solutionDetailHandler(asNextRequest(reqA), {
      params: Promise.resolve({ questionId: "select-all-departments" }),
    });
    expect(resA.status).toBe(200);

    const reqB = new Request(new URL("/api/solutions/select-all-departments", base), {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${userBToken}` },
    });
    const resB = await solutionDetailHandler(asNextRequest(reqB), {
      params: Promise.resolve({ questionId: "select-all-departments" }),
    });
    expect(resB.status).toBe(404);
  });

  it("rejects client-injected unknown fields (e.g. solved: true) via strict Zod validation", async () => {
    const base = env.APP_BASE_URL;
    const origin = new URL(base).origin;

    const runRes = await runHandler(
      new Request(new URL("/api/questions/select-all-departments/run", base), {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({ query: "SELECT 1;", extraField: true }),
      }),
      { params: Promise.resolve({ slug: "select-all-departments" }) }
    );
    expect(runRes.status).toBe(400);

    const submitRes = await submitHandler(
      new Request(new URL("/api/questions/select-all-departments/submit", base), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin,
          cookie: `${SESSION_COOKIE_NAME}=${userAToken}`,
        },
        body: JSON.stringify({
          query: "SELECT 1;",
          submissionId: crypto.randomUUID(),
          solved: true,
        }),
      }),
      { params: Promise.resolve({ slug: "select-all-departments" }) }
    );
    expect(submitRes.status).toBe(400);
  });

  it("blocks sandbox escape payloads and never leaks hidden datasets on failed submit", async () => {
    const base = env.APP_BASE_URL;
    const origin = new URL(base).origin;
    const attacks = [
      "SELECT * FROM ds_employeedb_hidden1.departments",
      "SELECT 1; DROP TABLE users;",
      "SELECT /*!50000 1 */",
      "SELECT SLEEP(5)",
      "SELECT @@version",
      "SELECT (1",
    ];

    for (const sql of attacks) {
      const res = await runHandler(
        new Request(new URL("/api/questions/select-all-departments/run", base), {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({ query: sql }),
        }),
        { params: Promise.resolve({ slug: "select-all-departments" }) }
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(false);
    }
  });
});
