import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { formatUtcDateTime, getAppPool, getSandboxMgrPool } from "@/server/db";
import { env } from "@/server/env";
import { hashToken } from "@/server/auth/session";
import { hashOtpCode } from "@/server/auth/reset";
import { getOrCreateSandbox, teardownSandboxById } from "@/server/playground/provisioner";
import * as cleanupRoute from "@/app/api/cron/cleanup/route";

const userIdsToCleanup: string[] = [];
const sandboxIdsToCleanup: string[] = [];
const unmanagedSchemaName = `play_unmanaged_${crypto.randomBytes(4).toString("hex")}`;

async function seedTestUser(tag: string) {
  const pool = getAppPool();
  const id = crypto.randomUUID();
  userIdsToCleanup.push(id);
  const nowStr = formatUtcDateTime(new Date());
  const email = `${tag}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}@cron-test.example`;
  await pool.query(
    `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
     VALUES (?, ?, ?, 'hash', ?, 'user', 'UTC', ?, ?)`,
    [id, email, email.toLowerCase(), tag, nowStr, nowStr]
  );
  return id;
}

describe("Cron Cleanup Endpoint & Hygiene Jobs (/api/cron/cleanup)", () => {
  beforeAll(async () => {
    const mgrPool = getSandboxMgrPool();
    await mgrPool.query(
      `CREATE DATABASE IF NOT EXISTS \`${unmanagedSchemaName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`
    );
  });

  afterAll(async () => {
    const pool = getAppPool();
    const mgrPool = getSandboxMgrPool();

    for (const id of sandboxIdsToCleanup) {
      await teardownSandboxById(id).catch(() => {});
    }
    if (userIdsToCleanup.length > 0) {
      await pool.query("DELETE FROM users WHERE id IN (?)", [userIdsToCleanup]);
    }
    await pool.query("DELETE FROM rate_limits WHERE `key` LIKE 'crontest:%'");
    await mgrPool.query(`DROP DATABASE IF EXISTS \`${unmanagedSchemaName}\``);
  });

  it("enforces Vercel Cron GET-only semantics and rejects missing or wrong CRON_SECRET", async () => {
    // Vercel Cron only invokes GET; POST handler must not be exported
    expect((cleanupRoute as Record<string, unknown>).POST).toBeUndefined();

    const missingAuth = await cleanupRoute.GET(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup`, { method: "GET" })
    );
    expect(missingAuth.status).toBe(401);

    const wrongScheme = await cleanupRoute.GET(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup`, {
        method: "GET",
        headers: { authorization: env.CRON_SECRET },
      })
    );
    expect(wrongScheme.status).toBe(401);

    const sameLengthWrong =
      env.CRON_SECRET.slice(0, -1) + (env.CRON_SECRET.endsWith("a") ? "b" : "a");
    const wrongSecret = await cleanupRoute.GET(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup`, {
        method: "GET",
        headers: { authorization: `Bearer ${sameLengthWrong}` },
      })
    );
    expect(wrongSecret.status).toBe(401);
  });

  it("supports dry-run, batching, 7d guest / 30d user TTL, preserves active + unmanaged play_* data, and is idempotent on re-run", async () => {
    const pool = getAppPool();
    const mgrPool = getSandboxMgrPool();
    const userId = await seedTestUser("cleanup_user");

    // 1. Seed 3 expired sessions + 1 active session
    const expiredSessionIds = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const activeSessionId = crypto.randomUUID();
    const pastIso = formatUtcDateTime(new Date(Date.now() - 2 * 60 * 60 * 1000));
    const futureIso = formatUtcDateTime(new Date(Date.now() + 2 * 60 * 60 * 1000));
    const nowIso = formatUtcDateTime(new Date());

    for (const sid of expiredSessionIds) {
      await pool.query(
        `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_seen_at, user_agent, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, 'vitest', NULL)`,
        [sid, userId, hashToken(sid), nowIso, pastIso, nowIso]
      );
    }
    await pool.query(
      `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_seen_at, user_agent, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, 'vitest', NULL)`,
      [activeSessionId, userId, hashToken(activeSessionId), nowIso, futureIso, nowIso]
    );

    // 2. Seed 1 expired OTP + 1 active OTP
    const expiredOtpId = crypto.randomUUID();
    const activeOtpId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO email_otps (id, user_id, purpose, code_hash, expires_at, attempts, consumed_at, created_at)
       VALUES (?, ?, 'password_reset', ?, ?, 0, NULL, ?)`,
      [expiredOtpId, userId, hashOtpCode("111111"), pastIso, nowIso]
    );
    await pool.query(
      `INSERT INTO email_otps (id, user_id, purpose, code_hash, expires_at, attempts, consumed_at, created_at)
       VALUES (?, ?, 'password_reset', ?, ?, 0, NULL, ?)`,
      [activeOtpId, userId, hashOtpCode("222222"), futureIso, nowIso]
    );

    // 3. Seed 1 stale rate limit (>24h) + 1 fresh rate limit (<24h)
    const staleRateKey = `crontest:stale:${crypto.randomUUID()}`;
    const freshRateKey = `crontest:fresh:${crypto.randomUUID()}`;
    const oldRateIso = formatUtcDateTime(new Date(Date.now() - 26 * 60 * 60 * 1000));
    await pool.query(
      "INSERT INTO rate_limits (`key`, window_start, count) VALUES (?, ?, 5)",
      [staleRateKey, oldRateIso]
    );
    await pool.query(
      "INSERT INTO rate_limits (`key`, window_start, count) VALUES (?, ?, 3)",
      [freshRateKey, nowIso]
    );

    // 4. Seed 4 playgrounds:
    //    - expired guest (8d idle) -> DROP
    //    - active guest (6d idle)  -> KEEP
    //    - expired user (31d idle) -> DROP
    //    - active user (29d idle)  -> KEEP
    const expGuest = await getOrCreateSandbox("guest", `exp_${crypto.randomUUID()}`);
    const actGuest = await getOrCreateSandbox("guest", `act_${crypto.randomUUID()}`);
    const expUserOwner = await seedTestUser("pg_exp_user");
    const actUserOwner = await seedTestUser("pg_act_user");
    const expUser = await getOrCreateSandbox("user", expUserOwner);
    const actUser = await getOrCreateSandbox("user", actUserOwner);
    sandboxIdsToCleanup.push(expGuest.id, actGuest.id, expUser.id, actUser.id);

    await pool.query(
      "UPDATE playgrounds SET last_used_at = UTC_TIMESTAMP(3) - INTERVAL 8 DAY WHERE id = ?",
      [expGuest.id]
    );
    await pool.query(
      "UPDATE playgrounds SET last_used_at = UTC_TIMESTAMP(3) - INTERVAL 6 DAY WHERE id = ?",
      [actGuest.id]
    );
    await pool.query(
      "UPDATE playgrounds SET last_used_at = UTC_TIMESTAMP(3) - INTERVAL 31 DAY WHERE id = ?",
      [expUser.id]
    );
    await pool.query(
      "UPDATE playgrounds SET last_used_at = UTC_TIMESTAMP(3) - INTERVAL 29 DAY WHERE id = ?",
      [actUser.id]
    );

    // 5. Dry-run reports eligible rows without mutating anything
    const dryRes = await cleanupRoute.GET(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup?dryRun=true`, {
        method: "GET",
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      })
    );
    expect(dryRes.status).toBe(200);
    const dryJson = await dryRes.json();
    expect(dryJson.data.dryRun).toBe(true);
    expect(dryJson.data.counts.sessions).toBeGreaterThanOrEqual(3);
    expect(dryJson.data.counts.otps).toBeGreaterThanOrEqual(1);
    expect(dryJson.data.counts.rateLimits).toBeGreaterThanOrEqual(1);
    expect(dryJson.data.counts.playgrounds).toBeGreaterThanOrEqual(2);

    // Verify nothing was deleted during dry-run
    const [drySessCheck] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM sessions WHERE id IN (?)",
      [expiredSessionIds]
    );
    expect(Number(drySessCheck[0].cnt)).toBe(3);

    // 6. Batched execution (batchSize=2&maxBatches=1 -> deletes at most 2 expired sessions, leaving >=1)
    const batch1Res = await cleanupRoute.GET(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup?batchSize=2&maxBatches=1`, {
        method: "GET",
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      })
    );
    expect(batch1Res.status).toBe(200);
    const batch1Json = await batch1Res.json();
    expect(batch1Json.data.dryRun).toBe(false);
    expect(batch1Json.data.counts.sessions).toBe(2);

    // 7. Full run finishes remaining expired records
    const batch2Res = await cleanupRoute.GET(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup?batchSize=100`, {
        method: "GET",
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      })
    );
    expect(batch2Res.status).toBe(200);
    const batch2Json = await batch2Res.json();
    expect(batch2Json.data.counts.sessions).toBeGreaterThanOrEqual(1);

    // 8. Verify active data SURVIVED
    const [actSessRows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM sessions WHERE id = ?",
      [activeSessionId]
    );
    expect(actSessRows).toHaveLength(1);

    const [actOtpRows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM email_otps WHERE id = ?",
      [activeOtpId]
    );
    expect(actOtpRows).toHaveLength(1);

    const [rateRows] = await pool.query<RowDataPacket[]>(
      "SELECT `key` FROM rate_limits WHERE `key` IN (?, ?)",
      [staleRateKey, freshRateKey]
    );
    expect(rateRows.map((r) => r.key)).toEqual([freshRateKey]);

    const [alivePgRows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM playgrounds WHERE id IN (?, ?, ?, ?)",
      [expGuest.id, actGuest.id, expUser.id, actUser.id]
    );
    expect(alivePgRows.map((r) => r.id).sort()).toEqual([actGuest.id, actUser.id].sort());

    // 9. Verify expired schemas AND db users were dropped from MySQL
    const [droppedSchemas] = await mgrPool.query<RowDataPacket[]>(
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME IN (?, ?)",
      [expGuest.schemaName, expUser.schemaName]
    );
    expect(droppedSchemas).toHaveLength(0);

    const [droppedUsers] = await mgrPool.query<RowDataPacket[]>(
      "SELECT User FROM mysql.user WHERE User IN (?, ?)",
      [expGuest.dbUser, expUser.dbUser]
    );
    expect(droppedUsers).toHaveLength(0);

    // 10. Verify unrecorded play_* schema was NOT dropped (only recorded schemas in playgrounds can be dropped)
    const [unmanagedCheck] = await mgrPool.query<RowDataPacket[]>(
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?",
      [unmanagedSchemaName]
    );
    expect(unmanagedCheck).toHaveLength(1);

    // 11. Second re-run changes nothing
    const rerunRes = await cleanupRoute.GET(
      new Request(`${env.APP_BASE_URL}/api/cron/cleanup`, {
        method: "GET",
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      })
    );
    expect(rerunRes.status).toBe(200);
    const rerunJson = await rerunRes.json();
    expect(rerunJson.data.counts).toEqual({
      sessions: 0,
      otps: 0,
      rateLimits: 0,
      playgrounds: 0,
      guestPlaygrounds: 0,
      userPlaygrounds: 0,
      schemasDropped: 0,
      dbUsersDropped: 0,
    });
  }, 30000);
});
