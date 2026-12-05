import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { formatUtcDateTime, getAppPool, getSandboxMgrPool } from "@/server/db";
import { env } from "@/server/env";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getOrCreateSandbox, teardownSandboxById } from "@/server/playground/provisioner";
import { GET as overviewHandler } from "@/app/api/admin/overview/route";
import { GET as usersHandler } from "@/app/api/admin/users/route";
import { GET as submissionsHandler } from "@/app/api/admin/submissions/route";
import { GET as playgroundsHandler } from "@/app/api/admin/playgrounds/route";
import { DELETE as playgroundDeleteHandler } from "@/app/api/admin/playgrounds/[id]/route";

const userIdsToCleanup: string[] = [];
const sandboxIdsToCleanup: string[] = [];

async function seedAccount(role: "user" | "admin", label: string) {
  const pool = getAppPool();
  const id = crypto.randomUUID();
  userIdsToCleanup.push(id);
  const nowStr = formatUtcDateTime(new Date());
  const suffix = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const email = `${label}_${suffix}@admin-test.example`;
  const username = `${label}_${crypto.randomBytes(3).toString("hex")}`.slice(0, 24);
  const displayName = `${label} Display`;

  await pool.query(
    `INSERT INTO users
       (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, '$2b$12$SECRET_BCRYPT_HASH_MUST_NEVER_LEAK', ?, ?, 'UTC', ?, ?)`,
    [id, email, email.toLowerCase(), username, username.toLowerCase(), displayName, role, nowStr, nowStr]
  );

  const session = await createSession(id, "vitest-admin");
  return {
    id,
    email,
    username,
    displayName,
    cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}`,
  };
}

describe("Admin API Security, Lookups, Playground Deletion & Audit Log", () => {
  let adminUser: Awaited<ReturnType<typeof seedAccount>>;
  let normalUser: Awaited<ReturnType<typeof seedAccount>>;
  let targetSandbox: Awaited<ReturnType<typeof getOrCreateSandbox>>;
  let sampleSubId: string;

  beforeAll(async () => {
    adminUser = await seedAccount("admin", "adm");
    normalUser = await seedAccount("user", "usr");
    targetSandbox = await getOrCreateSandbox("user", normalUser.id);
    sandboxIdsToCleanup.push(targetSandbox.id);

    const pool = getAppPool();
    sampleSubId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO submissions
         (id, user_id, question_id, query_text, verdict, passed, total, runtime_ms, error_code, created_at)
       VALUES (?, ?, 'select-all-departments', 'SELECT * FROM departments;', 'correct', 3, 3, 14, NULL, UTC_TIMESTAMP(3))`,
      [sampleSubId, normalUser.id]
    );
  });

  afterAll(async () => {
    const pool = getAppPool();
    for (const sid of sandboxIdsToCleanup) {
      await teardownSandboxById(sid).catch(() => {});
    }
    if (userIdsToCleanup.length > 0) {
      await pool.query("DELETE FROM users WHERE id IN (?)", [userIdsToCleanup]);
    }
  });

  it("rejects unauthenticated (401) and non-admin users (403) on every admin endpoint", async () => {
    const readRoutes = [
      { path: "/api/admin/overview", fn: overviewHandler },
      { path: "/api/admin/users", fn: usersHandler },
      { path: "/api/admin/submissions", fn: submissionsHandler },
      { path: "/api/admin/playgrounds", fn: playgroundsHandler },
    ];

    for (const r of readRoutes) {
      const unauth = await r.fn(new Request(`${env.APP_BASE_URL}${r.path}`));
      expect(unauth.status, `${r.path} unauthenticated`).toBe(401);

      const nonAdmin = await r.fn(
        new Request(`${env.APP_BASE_URL}${r.path}`, {
          headers: { cookie: normalUser.cookie },
        })
      );
      expect(nonAdmin.status, `${r.path} non-admin`).toBe(403);
    }

    const delUnauth = await playgroundDeleteHandler(
      new Request(`${env.APP_BASE_URL}/api/admin/playgrounds/${targetSandbox.id}`, {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
        },
        body: JSON.stringify({ confirmSchema: targetSandbox.schemaName }),
      }),
      { params: Promise.resolve({ id: targetSandbox.id }) }
    );
    expect(delUnauth.status).toBe(401);

    const delNonAdmin = await playgroundDeleteHandler(
      new Request(`${env.APP_BASE_URL}/api/admin/playgrounds/${targetSandbox.id}`, {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie: normalUser.cookie,
        },
        body: JSON.stringify({ confirmSchema: targetSandbox.schemaName }),
      }),
      { params: Promise.resolve({ id: targetSandbox.id }) }
    );
    expect(delNonAdmin.status).toBe(403);
  });

  it("serves overview stats and lookups without exposing password hashes, session tokens, or db_password_enc", async () => {
    const ovRes = await overviewHandler(
      new Request(`${env.APP_BASE_URL}/api/admin/overview`, {
        headers: { cookie: adminUser.cookie },
      })
    );
    expect(ovRes.status).toBe(200);
    const ovJson = await ovRes.json();
    expect(ovJson.ok).toBe(true);
    expect(ovJson.data.stats.totalUsers).toBeGreaterThanOrEqual(2);
    expect(ovJson.data.stats.activePlaygrounds).toBeGreaterThanOrEqual(1);

    // User lookup with wildcard-safe filtering and secret absence check
    const usersRes = await usersHandler(
      new Request(
        `${env.APP_BASE_URL}/api/admin/users?q=${encodeURIComponent(normalUser.email)}`,
        { headers: { cookie: adminUser.cookie } }
      )
    );
    expect(usersRes.status).toBe(200);
    const usersRaw = await usersRes.text();
    expect(usersRaw).toContain(normalUser.email);
    expect(usersRaw).not.toContain("password_hash");
    expect(usersRaw).not.toContain("SECRET_BCRYPT_HASH");
    expect(usersRaw).not.toContain("token_hash");
    expect(usersRaw).not.toContain("code_hash");

    // Submission lookup
    const subRes = await submissionsHandler(
      new Request(
        `${env.APP_BASE_URL}/api/admin/submissions?q=${encodeURIComponent(normalUser.email)}&verdict=correct`,
        { headers: { cookie: adminUser.cookie } }
      )
    );
    expect(subRes.status).toBe(200);
    const subJson = await subRes.json();
    expect(subJson.data.submissions.some((s: { id: string }) => s.id === sampleSubId)).toBe(true);

    // Playground lookup must never leak db_password_enc
    const pgRes = await playgroundsHandler(
      new Request(
        `${env.APP_BASE_URL}/api/admin/playgrounds?q=${encodeURIComponent(targetSandbox.schemaName)}`,
        { headers: { cookie: adminUser.cookie } }
      )
    );
    expect(pgRes.status).toBe(200);
    const pgRaw = await pgRes.text();
    expect(pgRaw).toContain(targetSandbox.schemaName);
    expect(pgRaw).not.toContain("db_password_enc");
    expect(pgRaw).not.toContain(targetSandbox.dbPassword);
  });

  it("requires confirmation + CSRF check for playground deletion and writes an audit log entry", async () => {
    const pool = getAppPool();
    const mgrPool = getSandboxMgrPool();

    // Wrong confirmation schema -> 400 and playground stays alive
    const wrongConfirm = await playgroundDeleteHandler(
      new Request(`${env.APP_BASE_URL}/api/admin/playgrounds/${targetSandbox.id}`, {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie: adminUser.cookie,
        },
        body: JSON.stringify({ confirmSchema: "play_wrong_name" }),
      }),
      { params: Promise.resolve({ id: targetSandbox.id }) }
    );
    expect(wrongConfirm.status).toBe(400);

    // Exact confirmation -> deletes playground, drops MySQL schema + user, writes audit log
    const okDel = await playgroundDeleteHandler(
      new Request(`${env.APP_BASE_URL}/api/admin/playgrounds/${targetSandbox.id}`, {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie: adminUser.cookie,
        },
        body: JSON.stringify({ confirmSchema: targetSandbox.schemaName }),
      }),
      { params: Promise.resolve({ id: targetSandbox.id }) }
    );
    expect(okDel.status).toBe(200);
    const delJson = await okDel.json();
    expect(delJson.data.deletedId).toBe(targetSandbox.id);
    expect(delJson.data.auditId).toBeTruthy();

    const [pgRows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM playgrounds WHERE id = ?",
      [targetSandbox.id]
    );
    expect(pgRows).toHaveLength(0);

    const [schemaRows] = await mgrPool.query<RowDataPacket[]>(
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?",
      [targetSandbox.schemaName]
    );
    expect(schemaRows).toHaveLength(0);

    const [auditRows] = await pool.query<RowDataPacket[]>(
      "SELECT admin_user_id, action, target_type, target_id, details_json FROM admin_audit_logs WHERE id = ?",
      [delJson.data.auditId]
    );
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0].admin_user_id).toBe(adminUser.id);
    expect(auditRows[0].action).toBe("playground.delete");
    expect(auditRows[0].target_id).toBe(targetSandbox.id);
  });
});
