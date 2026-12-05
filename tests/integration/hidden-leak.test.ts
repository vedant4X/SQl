import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { POST as runHandler } from "@/app/api/questions/[slug]/run/route";
import { POST as submitHandler } from "@/app/api/questions/[slug]/submit/route";
import { GET as questionHandler } from "@/app/api/questions/[slug]/route";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";

function asNextRequest(req: Request): NextRequest {
  return req as unknown as NextRequest;
}

async function createTestUser() {
  const userId = crypto.randomUUID();
  const pool = getAppPool();
  const now = new Date();
  const nowFormatted = formatUtcDateTime(now);
  const email = `hidden_leak_${Date.now()}@example.com`;
  const username = `hl_${Date.now().toString(36)}`;

  await pool.query(
    `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'hash123', 'Hidden Leak Tester', 'user', 'UTC', ?, ?)`,
    [userId, email, email.toLowerCase(), username, username.toLowerCase(), nowFormatted, nowFormatted]
  );

  const session = await createSession(userId, "test-agent");
  return { userId, sessionToken: session.token };
}

describe("Security Invariant: Hidden Data Leak Prevention (Section 8 & 9)", () => {
  it("GET /api/questions/[slug]: sanitized question endpoint never exposes referenceQuery or solutionExplanation", async () => {
    const req = new Request("http://localhost:3000/api/questions/select-all-departments", {
      method: "GET",
    });

    const res = await questionHandler(asNextRequest(req), {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    const rawText = JSON.stringify(data);

    expect(data.referenceQuery).toBeUndefined();
    expect(data.solutionExplanation).toBeUndefined();
    expect(data.hints).toBeUndefined();
    expect(rawText).not.toContain("referenceQuery");
    expect(rawText).not.toContain("solutionExplanation");
  });

  it("POST /api/questions/[slug]/submit: failing hidden test cases never expose rows, columns, or dataset names", async () => {
    const { sessionToken } = await createTestUser();
    const submissionId = crypto.randomUUID();

    // Query that hardcodes IDs from sample dataset to intentionally pass sample but fail hidden
    const req = new Request("http://localhost:3000/api/questions/select-all-departments/submit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
      body: JSON.stringify({
        query: "SELECT department_id, name FROM departments WHERE department_id IN (1, 2, 3) ORDER BY department_id ASC;",
        submissionId,
      }),
    });

    const res = await submitHandler(req, {
      params: Promise.resolve({ slug: "select-all-departments" }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.verdict).toBe("incorrect");

    const jsonString = JSON.stringify(data);
    expect(jsonString).not.toContain("ds_employeedb_hidden1");
    expect(jsonString).not.toContain("ds_employeedb_hidden2");
    expect(data.hiddenData).toBeUndefined();
    expect(data.sampleDiff).toBeUndefined(); // diff only on sample failure
  });

  it("POST /api/questions/[slug]/run: rejects hidden schema access, information_schema discovery, and sample bypass", async () => {
    const queries = [
      "SELECT * FROM ds_employeedb_hidden1.departments",
      "SELECT * FROM ds_employeedb_hidden2.departments",
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA",
      "SELECT * FROM ds_banking_sample.banking_primary",
    ];

    for (let i = 0; i < queries.length; i++) {
      const req = new Request("http://localhost:3000/api/questions/select-all-departments/run", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `198.51.100.${10 + i}`,
        },
        body: JSON.stringify({ query: queries[i] }),
      });

      const res = await runHandler(req, {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(false);
      expect(data.error.code).toBe("FORBIDDEN_QUERY");
      expect(JSON.stringify(data)).not.toContain("hidden1");
      expect(JSON.stringify(data)).not.toContain("hidden2");
    }
  });
});
