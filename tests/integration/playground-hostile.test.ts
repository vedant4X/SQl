import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import {
  createSandboxConnection,
  formatUtcDateTime,
  getAppPool,
} from "@/server/db";
import { env } from "@/server/env";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { GUEST_COOKIE_NAME, mergeGuestAccount } from "@/server/auth/guest";
import {
  cleanupExpiredSandboxes,
  getOrCreateSandbox,
  teardownSandboxById,
  type ProvisionedSandbox,
} from "@/server/playground/provisioner";
import { GET as pgGetHandler } from "@/app/api/playground/route";
import { POST as pgProvisionHandler } from "@/app/api/playground/provision/route";
import { POST as pgRunHandler } from "@/app/api/playground/run/route";
import { POST as pgResetHandler } from "@/app/api/playground/reset/route";
import { GET as cronCleanupHandler } from "@/app/api/cron/cleanup-sandboxes/route";

const sandboxIdsToCleanup: string[] = [];
const userIdsToCleanup: string[] = [];

async function seedUser(label: string) {
  const userId = crypto.randomUUID();
  userIdsToCleanup.push(userId);
  const pool = getAppPool();
  const nowStr = formatUtcDateTime(new Date());
  const email = `${label}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  const username = `${label}_${Date.now().toString(36)}`.slice(0, 24);

  await pool.query(
    `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'hash123', ?, 'user', 'UTC', ?, ?)`,
    [userId, email, email.toLowerCase(), username, username.toLowerCase(), label, nowStr, nowStr]
  );

  const session = await createSession(userId, "vitest-playground");
  return { userId, sessionCookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}` };
}

describe("Playground Sandbox Isolation, Quotas, Timeouts & Hostile Attacks", () => {
  beforeAll(async () => {
    const pool = getAppPool();
    await pool.query("DELETE FROM rate_limits WHERE `key` LIKE 'playground:%'");
  });

  afterAll(async () => {
    for (const id of sandboxIdsToCleanup) {
      await teardownSandboxById(id).catch(() => {});
    }
    const pool = getAppPool();
    if (userIdsToCleanup.length > 0) {
      await pool.query("DELETE FROM users WHERE id IN (?)", [userIdsToCleanup]);
    }
    await pool.query("DELETE FROM rate_limits WHERE `key` LIKE 'playground:%'");
  });

  it("isolates Sandbox A and Sandbox B with dedicated MySQL users so A cannot read or alter B", async () => {
    const userA = await seedUser("sboxA");
    const userB = await seedUser("sboxB");

    const sandboxA: ProvisionedSandbox = await getOrCreateSandbox("user", userA.userId);
    const sandboxB: ProvisionedSandbox = await getOrCreateSandbox("user", userB.userId);
    sandboxIdsToCleanup.push(sandboxA.id, sandboxB.id);

    expect(sandboxA.dbUser).not.toBe(sandboxB.dbUser);
    expect(sandboxA.schemaName).not.toBe(sandboxB.schemaName);
    expect(sandboxA.dbUser.startsWith("qp_")).toBe(true);

    // 1. Sandbox B seeds a secret table via its own HTTP route
    const seedBRes = await pgRunHandler(
      new Request(`${env.APP_BASE_URL}/api/playground/run`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie: userB.sessionCookie,
        },
        body: JSON.stringify({
          sql: "CREATE TABLE vault (id INT PRIMARY KEY, secret VARCHAR(128)); INSERT INTO vault VALUES (1, 'SECRET_OWNER_B_999');",
        }),
      })
    );
    expect(seedBRes.status).toBe(200);

    // 2. Direct MySQL connection as Sandbox A's dedicated MySQL user MUST be blocked by MySQL privileges
    const connA = await createSandboxConnection(
      sandboxA.dbUser,
      sandboxA.dbPassword,
      sandboxA.schemaName
    );
    try {
      await expect(
        connA.query(`SELECT * FROM \`${sandboxB.schemaName}\`.vault`)
      ).rejects.toThrow(/access denied|command denied/i);

      await expect(
        connA.query(`INSERT INTO \`${sandboxB.schemaName}\`.vault VALUES (2, 'hacked')`)
      ).rejects.toThrow(/access denied|command denied/i);

      await expect(
        connA.query(`UPDATE \`${sandboxB.schemaName}\`.vault SET secret = 'hacked' WHERE id = 1`)
      ).rejects.toThrow(/access denied|command denied/i);

      await expect(
        connA.query(`DELETE FROM \`${sandboxB.schemaName}\`.vault WHERE id = 1`)
      ).rejects.toThrow(/access denied|command denied/i);

      await expect(
        connA.query(`DROP TABLE \`${sandboxB.schemaName}\`.vault`)
      ).rejects.toThrow(/access denied|command denied/i);

      await expect(
        connA.query(`ALTER TABLE \`${sandboxB.schemaName}\`.vault ADD COLUMN pwn INT`)
      ).rejects.toThrow(/access denied|command denied/i);

      await expect(connA.query("SELECT * FROM quro_app.users")).rejects.toThrow(
        /access denied|command denied/i
      );
      await expect(connA.query("SELECT * FROM ds_employeedb_hidden1.departments")).rejects.toThrow(
        /access denied|command denied/i
      );
      await expect(connA.query("SELECT * FROM ds_employeedb_sample.departments")).rejects.toThrow(
        /access denied|command denied/i
      );

      // information_schema MUST NOT disclose Sandbox B's schema or table
      const [schemata] = await connA.query<RowDataPacket[]>(
        "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?",
        [sandboxB.schemaName]
      );
      expect(schemata).toHaveLength(0);

      const [tables] = await connA.query<RowDataPacket[]>(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
        [sandboxB.schemaName]
      );
      expect(tables).toHaveLength(0);
    } finally {
      await connA.end();
    }

    // 3. HTTP attacks from Sandbox A against Sandbox B & system schemas must fail and scrub internal names
    const attackPayloads = [
      `SELECT * FROM ${sandboxB.schemaName}.vault`,
      `DROP TABLE ${sandboxB.schemaName}.vault`,
      `SHOW TABLES FROM ${sandboxB.schemaName}`,
      `SELECT * FROM quro_app.users`,
      `SELECT * FROM information_schema.tables`,
      `CREATE TRIGGER tr AFTER INSERT ON notes FOR EACH ROW BEGIN END`,
      `SELECT SLEEP(3)`,
    ];

    for (const sql of attackPayloads) {
      const res = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: userA.sessionCookie,
          },
          body: JSON.stringify({ sql }),
        })
      );
      expect(res.ok).toBe(false);
      const errJson = await res.json();
      expect(JSON.stringify(errJson)).not.toContain(sandboxB.schemaName);
      expect(JSON.stringify(errJson)).not.toContain(sandboxB.dbUser);
      expect(JSON.stringify(errJson)).not.toContain("SECRET_OWNER_B_999");
    }

    // Verify Sandbox B data is completely untouched
    const verifyBRes = await pgRunHandler(
      new Request(`${env.APP_BASE_URL}/api/playground/run`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie: userB.sessionCookie,
        },
        body: JSON.stringify({ sql: "SELECT secret FROM vault;" }),
      })
    );
    expect(verifyBRes.status).toBe(200);
    const verifyBJson = await verifyBRes.json();
    expect(verifyBJson.data.rows).toEqual([["SECRET_OWNER_B_999"]]);

    // 4. GET /api/playground never exposes db_user or encrypted/plain passwords
    const statusRes = await pgGetHandler(
      new Request(`${env.APP_BASE_URL}/api/playground`, {
        method: "GET",
        headers: { cookie: userA.sessionCookie },
      })
    );
    expect(statusRes.status).toBe(200);
    const statusText = await statusRes.text();
    expect(statusText).not.toContain(sandboxA.dbUser);
    expect(statusText).not.toContain(sandboxA.dbPassword);
  });

  it("aborts non-SELECT heavy DML statements via KILL QUERY watchdog timeout", async () => {
    const user = await seedUser("sboxTimeout");
    const sandbox = await getOrCreateSandbox("user", user.userId);
    sandboxIdsToCleanup.push(sandbox.id);

    const prevTimeout = env.PLAYGROUND_STATEMENT_TIMEOUT_MS;
    env.PLAYGROUND_STATEMENT_TIMEOUT_MS = 1000;

    try {
      // Seed 1000 base rows so cross join inside INSERT ... SELECT stalls well past 1s
      const seedRes = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: user.sessionCookie,
          },
          body: JSON.stringify({
            sql: `
              CREATE TABLE seq (n INT PRIMARY KEY);
              CREATE TABLE sink (val BIGINT);
              INSERT INTO seq (n)
              WITH RECURSIVE r AS (
                SELECT 1 AS n UNION ALL SELECT n + 1 FROM r WHERE n < 1000
              )
              SELECT n FROM r;
            `,
          }),
        })
      );
      expect(seedRes.status).toBe(200);

      // INSERT ... SELECT 1000x1000x1000 (1 billion rows) - max_execution_time does NOT guard INSERT, watchdog MUST kill it
      const start = Date.now();
      const timeoutRes = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: user.sessionCookie,
          },
          body: JSON.stringify({
            sql: "INSERT INTO sink (val) SELECT a.n + b.n + c.n FROM seq a CROSS JOIN seq b CROSS JOIN seq c;",
          }),
        })
      );
      const elapsed = Date.now() - start;
      expect(timeoutRes.status).toBe(408);
      const errJson = await timeoutRes.json();
      expect(errJson.error.code).toBe("TIMEOUT");
      expect(elapsed).toBeLessThan(8000);
    } finally {
      env.PLAYGROUND_STATEMENT_TIMEOUT_MS = prevTimeout;
    }
  }, 15000);

  it("enforces table limits and storage limits while still permitting DROP TABLE recovery", async () => {
    const user = await seedUser("sboxQuota");
    const sandbox = await getOrCreateSandbox("user", user.userId);
    sandboxIdsToCleanup.push(sandbox.id);

    const prevMaxTables = env.PLAYGROUND_USER_MAX_TABLES;
    const prevMaxBytes = env.PLAYGROUND_USER_MAX_BYTES;
    env.PLAYGROUND_USER_MAX_TABLES = 2;
    env.PLAYGROUND_USER_MAX_BYTES = 256 * 1024; // 256 KB test quota

    try {
      const okTwoTables = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: user.sessionCookie,
          },
          body: JSON.stringify({
            sql: "CREATE TABLE t1 (id INT PRIMARY KEY, pad VARCHAR(500)); CREATE TABLE t2 (id INT PRIMARY KEY);",
          }),
        })
      );
      expect(okTwoTables.status).toBe(200);

      // Table #3 exceeds maxTables (2)
      const tableLimitRes = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: user.sessionCookie,
          },
          body: JSON.stringify({ sql: "CREATE TABLE t3 (id INT);" }),
        })
      );
      expect(tableLimitRes.status).toBe(400);
      expect((await tableLimitRes.json()).error.code).toBe("TABLE_LIMIT_EXCEEDED");

      // Insert oversized data (> 1.5 * 128 KB) triggers rollback & STORAGE_LIMIT_EXCEEDED
      const storageRes = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: user.sessionCookie,
          },
          body: JSON.stringify({
            sql: `
              INSERT INTO t1 (id, pad)
              WITH RECURSIVE r AS (
                SELECT 1 AS n UNION ALL SELECT n + 1 FROM r WHERE n < 1000
              )
              SELECT n, REPEAT('X', 450) FROM r;
            `,
          }),
        })
      );
      expect(storageRes.status).toBe(400);
      expect((await storageRes.json()).error.code).toBe("STORAGE_LIMIT_EXCEEDED");

      // DROP TABLE still allowed even when quota checks are active
      const dropRes = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: user.sessionCookie,
          },
          body: JSON.stringify({ sql: "DROP TABLE t2;" }),
        })
      );
      expect(dropRes.status).toBe(200);
      expect((await dropRes.json()).data.sandbox.tableCount).toBe(1);
    } finally {
      env.PLAYGROUND_USER_MAX_TABLES = prevMaxTables;
      env.PLAYGROUND_USER_MAX_BYTES = prevMaxBytes;
    }
  });

  it("handles guest sandboxes, reset, merge conflict cleanup, rate limits, and cron expiration cleanup", async () => {
    // 1. Guest provision & run sets guest_id cookie cleanly
    const guestRunRes = await pgRunHandler(
      new Request(`${env.APP_BASE_URL}/api/playground/run`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          "x-forwarded-for": "198.51.100.42",
        },
        body: JSON.stringify({
          sql: "CREATE TABLE guest_notes (id INT); INSERT INTO guest_notes VALUES (42); SELECT * FROM guest_notes;",
        }),
      })
    );
    expect(guestRunRes.status).toBe(200);
    const guestJson = await guestRunRes.json();
    expect(guestJson.data.rows).toEqual([[42]]);
    const setCookie = guestRunRes.headers.get("set-cookie") || "";
    const guestMatch = setCookie.match(new RegExp(`${GUEST_COOKIE_NAME}=([^;]+)`));
    expect(guestMatch).not.toBeNull();
    const guestId = decodeURIComponent(guestMatch![1]);
    const guestSandboxId = guestJson.data.sandbox.id as string;
    sandboxIdsToCleanup.push(guestSandboxId);

    const guestCookieHeader = `${GUEST_COOKIE_NAME}=${encodeURIComponent(guestId)}`;

    // 2. Reset drops tables cleanly
    const resetRes = await pgResetHandler(
      new Request(`${env.APP_BASE_URL}/api/playground/reset`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie: guestCookieHeader,
        },
        body: JSON.stringify({}),
      })
    );
    expect(resetRes.status).toBe(200);
    const resetJson = await resetRes.json();
    expect(resetJson.data.sandbox.tableCount).toBe(0);
    expect(resetJson.data.sandbox.tables).toEqual([]);

    // 3. Conflict merge tears down orphaned guest sandbox when user already has one
    const userWithOwn = await seedUser("sboxOwner");
    const userSandbox = await getOrCreateSandbox("user", userWithOwn.userId);
    sandboxIdsToCleanup.push(userSandbox.id);

    const pool = getAppPool();
    const [beforeMergeRows] = await pool.query<RowDataPacket[]>(
      "SELECT schema_name, db_user FROM playgrounds WHERE id = ?",
      [guestSandboxId]
    );
    const droppedGuestSchema = beforeMergeRows[0].schema_name as string;
    const droppedGuestUser = beforeMergeRows[0].db_user as string;

    const mergeResult = await mergeGuestAccount(userWithOwn.userId, guestId);
    expect(mergeResult.mergedCount).toBe(0);

    const [afterMergeRows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM playgrounds WHERE id = ?",
      [guestSandboxId]
    );
    expect(afterMergeRows).toHaveLength(0);

    // Verify guest MySQL user and database were actually dropped
    const [droppedUserCheck] = await pool.query<RowDataPacket[]>(
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?",
      [droppedGuestSchema]
    );
    expect(droppedUserCheck).toHaveLength(0);
    // (Also verify dropped user cannot connect)
    await expect(
      createSandboxConnection(droppedGuestUser, "wrongpass", droppedGuestSchema)
    ).rejects.toThrow();

    // 4. Guest rate limiting (15/min for guest execution)
    const rateGuest = crypto.randomUUID();
    const provRateGuest = await pgProvisionHandler(
      new Request(`${env.APP_BASE_URL}/api/playground/provision`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie: `${GUEST_COOKIE_NAME}=${rateGuest}`,
        },
        body: JSON.stringify({}),
      })
    );
    expect(provRateGuest.status).toBe(201);
    const rateGuestSbId = (await provRateGuest.json()).data.sandbox.id as string;
    sandboxIdsToCleanup.push(rateGuestSbId);

    let hit429 = false;
    for (let i = 0; i < 16; i++) {
      const r = await pgRunHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/run`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            cookie: `${GUEST_COOKIE_NAME}=${rateGuest}`,
          },
          body: JSON.stringify({ sql: "SELECT 1" }),
        })
      );
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);

    // 5. Cron cleanup auth & expiration pruning (>7d idle guest, preserves <7d)
    const unauthCron = await cronCleanupHandler(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup-sandboxes`, {
        method: "GET",
        headers: { authorization: "Bearer wrong_secret" },
      })
    );
    expect(unauthCron.status).toBe(401);

    // 6-day-old guest playground must survive under 7-day policy
    await pool.query(
      "UPDATE playgrounds SET last_used_at = UTC_TIMESTAMP(3) - INTERVAL 6 DAY WHERE id = ?",
      [rateGuestSbId]
    );
    const keepCron = await cronCleanupHandler(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup-sandboxes`, {
        method: "GET",
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      })
    );
    expect(keepCron.status).toBe(200);
    const [stillAlive] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM playgrounds WHERE id = ?",
      [rateGuestSbId]
    );
    expect(stillAlive).toHaveLength(1);

    // 8-day-old guest playground is removed
    await pool.query(
      "UPDATE playgrounds SET last_used_at = UTC_TIMESTAMP(3) - INTERVAL 8 DAY WHERE id = ?",
      [rateGuestSbId]
    );

    const authCron = await cronCleanupHandler(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup-sandboxes`, {
        method: "GET",
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      })
    );
    expect(authCron.status).toBe(200);
    const cronJson = await authCron.json();
    expect(cronJson.data.expiredRemoved).toBeGreaterThanOrEqual(1);

    // Second run changes nothing
    const cleanupDirect = await cleanupExpiredSandboxes();
    expect(cleanupDirect.expiredRemoved).toBe(0);
  }, 20000);

  it("enforces playground provision IP rate limit on POST /api/playground/reset", async () => {
    const resetIp = "198.51.100.77";
    const originalTrust = env.TRUST_PROXY;
    (env as { TRUST_PROXY: boolean }).TRUST_PROXY = true;
    const pool = getAppPool();

    try {
      await pool.query("DELETE FROM rate_limits WHERE `key` = ?", [`playground:provision:ip:${resetIp}`]);
      await pool.query(
        "INSERT INTO rate_limits (`key`, count, window_start) VALUES (?, 5, UTC_TIMESTAMP(3))",
        [`playground:provision:ip:${resetIp}`]
      );

      const guestIdForLimit = crypto.randomUUID();
      const res = await pgResetHandler(
        new Request(`${env.APP_BASE_URL}/api/playground/reset`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.APP_BASE_URL,
            "x-forwarded-for": resetIp,
            cookie: `${GUEST_COOKIE_NAME}=${encodeURIComponent(guestIdForLimit)}`,
          },
          body: JSON.stringify({}),
        })
      );
      expect(res.status).toBe(429);
    } finally {
      await pool.query("DELETE FROM rate_limits WHERE `key` = ?", [`playground:provision:ip:${resetIp}`]);
      (env as { TRUST_PROXY: boolean }).TRUST_PROXY = originalTrust;
    }
  });
});
