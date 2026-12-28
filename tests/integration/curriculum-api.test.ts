import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { env } from "@/server/env";
import { GET as levelsHandler } from "@/app/api/levels/route";
import { GET as topicHandler } from "@/app/api/topics/[slug]/route";
import { GET as questionHandler } from "@/app/api/questions/[slug]/route";
import { GET as schemaHandler } from "@/app/api/questions/[slug]/schema/route";
import { POST as previewHandler } from "@/app/api/questions/[slug]/preview/route";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import type { CurriculumLevelMeta, QuestionSummary, QuestionPublic } from "@/server/curriculum/catalog";

function asNextRequest(req: Request): NextRequest {
  return req as unknown as NextRequest;
}

interface TableColumnMetadata {
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
}

interface TableMetadata {
  name: string;
  columns: TableColumnMetadata[];
}

interface SchemaResponseData {
  dataset: string;
  tables: TableMetadata[];
}

interface PreviewResponseData {
  dataset: string;
  table: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

describe("Curriculum API Integration Tests (Section 7A)", () => {
  let appConn: mysql.Connection;
  const testUserId = crypto.randomUUID();
  const testEmail = `curriculum-${crypto.randomUUID().slice(0, 8)}@test-curriculum.dev`;
  let sessionToken = "";

  beforeAll(async () => {
    appConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_APP_USER,
      password: env.MYSQL_APP_PASSWORD,
      database: env.MYSQL_APP_DATABASE,
      charset: "utf8mb4",
      timezone: "Z",
    });

    // Create a test user
    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, display_name, role, password_hash, timezone, created_at, updated_at)
       VALUES (?, ?, ?, 'Curriculum Student', 'user', 'dummy_hash', 'UTC', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
      [testUserId, testEmail, testEmail.toLowerCase()]
    );

    // Create session
    const sessionRes = await createSession(testUserId, "Vitest Curriculum Test");
    sessionToken = sessionRes.token;

    // Record question progress for select-all-departments as solved
    await appConn.query(
      `INSERT INTO question_progress 
         (user_id, question_id, status, attempts, hints_used, solution_viewed, first_solved_at, best_runtime_ms, last_solved_at)
       VALUES
         (?, 'select-all-departments', 'solved', 1, 0, 0, UTC_TIMESTAMP(3), 12, UTC_TIMESTAMP(3)),
         (?, 'filter-engineering-department', 'solved', 1, 0, 0, UTC_TIMESTAMP(3), 21, UTC_TIMESTAMP(3))`,
      [testUserId, testUserId]
    );
  });

  afterAll(async () => {
    await appConn.query("DELETE FROM users WHERE id = ?", [testUserId]);
    await appConn.end();
  });

  // 1. GET /api/levels
  describe("GET /api/levels", () => {
    it("returns 10 curriculum levels with topic and question counts", async () => {
      const res = await levelsHandler();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      expect(json.data).toHaveLength(10);

      const l1 = (json.data as CurriculumLevelMeta[]).find((l) => l.level === 1);
      expect(l1?.questionCount).toBe(120);
      expect(l1?.topicCount).toBe(3);

      for (let lvl = 2; lvl <= 10; lvl++) {
        const meta = (json.data as CurriculumLevelMeta[]).find((l) => l.level === lvl);
        expect(meta?.questionCount).toBe(40);
        expect(meta?.topicCount).toBe(1);
      }
    });
  });

  // 2. GET /api/topics/[slug]
  describe("GET /api/topics/[slug]", () => {
    it("returns 40 questions for guest with status = null", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/topics/select-basics`);
      const res = await topicHandler(asNextRequest(req), { params: Promise.resolve({ slug: "select-basics" }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      expect(json.data.topic.slug).toBe("select-basics");
      expect(json.data.questions).toHaveLength(40);

      // Guest: all question statuses should be null
      (json.data.questions as QuestionSummary[]).forEach((q) => {
        expect(q.status).toBeNull();
      });
    });

    it("returns solved status for authenticated user", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/topics/select-basics`, {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
      });
      const res = await topicHandler(asNextRequest(req), { params: Promise.resolve({ slug: "select-basics" }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);

      const questions = json.data.questions as QuestionSummary[];
      const solvedQ = questions.find((q) => q.slug === "select-all-departments");
      expect(solvedQ).toBeDefined();
      expect(solvedQ?.status).toBe("solved");
      expect(solvedQ?.problemNumber).toBe(1);

      const otherQ = questions.find((q) => q.slug === "select-employee-names");
      expect(otherQ?.status).toBeNull();
      expect(otherQ?.problemNumber).toBe(2);

      // Fresh/unsolved problems stay at top; solved problems move to bottom with problemNumber unchanged
      expect(questions[0].slug).toBe("select-employee-names");
      expect(questions[0].problemNumber).toBe(2);
      expect(questions[questions.length - 1].slug).toBe("select-all-departments");
      expect(questions[questions.length - 1].problemNumber).toBe(1);
    });

    it("returns 200 for where-filtering and distinct topics", async () => {
      const req1 = new Request(`${env.APP_BASE_URL}/api/topics/where-filtering`);
      const res1 = await topicHandler(asNextRequest(req1), { params: Promise.resolve({ slug: "where-filtering" }) });
      expect(res1.status).toBe(200);
      const json1 = await res1.json();
      expect(json1.data.questions).toHaveLength(40);

      const req2 = new Request(`${env.APP_BASE_URL}/api/topics/distinct`);
      const res2 = await topicHandler(asNextRequest(req2), { params: Promise.resolve({ slug: "distinct" }) });
      expect(res2.status).toBe(200);
      const json2 = await res2.json();
      expect(json2.data.questions).toHaveLength(40);
    });

    it("returns 404 for nonexistent topic", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/topics/non-existent`);
      const res = await topicHandler(asNextRequest(req), { params: Promise.resolve({ slug: "non-existent" }) });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe("NOT_FOUND");
    });
  });

  // 3. GET /api/questions/[slug]
  describe("GET /api/questions/[slug]", () => {
    it("returns sanitized question details without referenceQuery, hints, or solution", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments`);
      const res = await questionHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      const q = json.data as QuestionPublic;

      expect(q.slug).toBe("select-all-departments");
      expect(q.title).toBeDefined();
      expect(q.descriptionMarkdown).toBeDefined();
      expect(q.starterQuery).toBeDefined();
      expect(q.dataset).toBe("employeedb");
      expect(q.hintCount).toBe(3);

      // Crucial security assertions: NEVER leak referenceQuery, hints, or solution
      const raw = q as unknown as Record<string, unknown>;
      expect(raw.referenceQuery).toBeUndefined();
      expect(raw.hints).toBeUndefined();
      expect(raw.solutionExplanation).toBeUndefined();
      expect(q.userProgress).toBeNull();
    });

    it("attaches userProgress when authenticated", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments`, {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
        },
      });
      const res = await questionHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      const q = json.data as QuestionPublic;
      expect(q.userProgress).not.toBeNull();
      expect(q.userProgress?.status).toBe("solved");
      expect(q.userProgress?.bestRuntimeMs).toBe(12);
    });

    it("keeps saved progress on the same slug when its problem number moves from 33 to 41", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/topics/where-filtering`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken}` },
      });
      const res = await topicHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "where-filtering" }),
      });
      expect(res.status).toBe(200);
      const { data } = await res.json();
      const questions = data.questions as QuestionSummary[];
      expect(questions).toHaveLength(40);
      expect(questions.at(-1)).toMatchObject({
        slug: "filter-engineering-department",
        problemNumber: 41,
        status: "solved",
      });
    });

    it("returns 404 for nonexistent question slug", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/nonexistent-slug`);
      const res = await questionHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "nonexistent-slug" }),
      });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe("NOT_FOUND");
    });
  });

  // 4. GET /api/questions/[slug]/schema
  describe("GET /api/questions/[slug]/schema", () => {
    it("returns table and column metadata for the question dataset", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments/schema`);
      const res = await schemaHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      const data = json.data as SchemaResponseData;
      expect(data.dataset).toBe("employeedb");
      expect(Array.isArray(data.tables)).toBe(true);

      const tableNames = data.tables.map((t) => t.name.toLowerCase());
      expect(tableNames).toContain("departments");
      expect(tableNames).toContain("employees");
      expect(tableNames).toContain("salaries");
      expect(tableNames).toContain("titles");

      const deptTable = data.tables.find((t) => t.name === "departments");
      expect(deptTable?.columns.some((c) => c.name === "department_id")).toBe(true);
      expect(deptTable?.columns.some((c) => c.name === "name")).toBe(true);
    });

    it("returns 404 for nonexistent question slug", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/fake-slug/schema`);
      const res = await schemaHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "fake-slug" }),
      });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe("NOT_FOUND");
    });
  });

  // 5. POST /api/questions/[slug]/preview
  describe("POST /api/questions/[slug]/preview", () => {
    it("returns first 10 rows of an allowed table from question dataset", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments/preview`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: env.APP_BASE_URL },
        body: JSON.stringify({ table: "departments" }),
      });
      const res = await previewHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      const data = json.data as PreviewResponseData;
      expect(data.table).toBe("departments");
      expect(data.columns).toEqual(expect.arrayContaining(["department_id", "name"]));
      expect(data.rows.length).toBeGreaterThanOrEqual(1);
      expect(data.rows.length).toBeLessThanOrEqual(10);
    });

    it("handles case-insensitive table names", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments/preview`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: env.APP_BASE_URL },
        body: JSON.stringify({ table: "DEPARTMENTS" }),
      });
      const res = await previewHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      const data = json.data as PreviewResponseData;
      expect(data.rows.length).toBeGreaterThanOrEqual(1);
    });

    it("rejects tables outside the question dataset with 400 INVALID_TABLE", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments/preview`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: env.APP_BASE_URL },
        body: JSON.stringify({ table: "products" }), // products is in ecommercedb, not employeedb
      });
      const res = await previewHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe("INVALID_TABLE");
    });

    it("rejects SQL injection attempts in table name", async () => {
      const hostileTables = [
        "departments; DROP TABLE departments",
        "quro_app.users",
        "departments` WHERE 1=1",
        "information_schema.tables",
        "../../etc/passwd",
      ];

      for (const table of hostileTables) {
        const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments/preview`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: env.APP_BASE_URL },
          body: JSON.stringify({ table }),
        });
        const res = await previewHandler(asNextRequest(req), {
          params: Promise.resolve({ slug: "select-all-departments" }),
        });
        expect(res.status).toBe(400);
        const json = await res.json();
        expect(json.ok).toBe(false);
      }
    });

    it("rejects unknown extra fields with 400 validation error (strict schema)", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/select-all-departments/preview`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: env.APP_BASE_URL },
        body: JSON.stringify({ table: "departments", extraField: "malicious" }),
      });
      const res = await previewHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "select-all-departments" }),
      });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.ok).toBe(false);
    });

    it("returns 404 for preview on nonexistent question", async () => {
      const req = new Request(`${env.APP_BASE_URL}/api/questions/fake-q/preview`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: env.APP_BASE_URL },
        body: JSON.stringify({ table: "departments" }),
      });
      const res = await previewHandler(asNextRequest(req), {
        params: Promise.resolve({ slug: "fake-q" }),
      });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe("NOT_FOUND");
    });
  });
});
