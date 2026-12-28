import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import crypto from "node:crypto";
import { env } from "@/server/env";
import { POST as mergeGuestHandler } from "@/app/api/auth/merge-guest/route";
import { createSession } from "@/server/auth/session";
import { formatUtcDateTime } from "@/server/db";

describe("Guest Progress & Playground Merge Tests (Section 11B & 18)", () => {
  let appConn: mysql.Connection;
  let testUserId: string;
  let userSessionCookie: string;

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

    // Create a test user and session
    testUserId = crypto.randomUUID();
    const now = formatUtcDateTime(new Date());
    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, 'dummyhash', 'Test Merge User', 'user', 'UTC', ?, ?)`,
      [testUserId, `merge-${testUserId}@test.dev`, `merge-${testUserId}@test.dev`, now, now]
    );

    const session = await createSession(testUserId);
    userSessionCookie = `quro_session=${session.token}`;
  });

  afterAll(async () => {
    await appConn.query("DELETE FROM user_drafts WHERE user_id = ?", [testUserId]);
    await appConn.query("DELETE FROM playgrounds WHERE owner_id = ?", [testUserId]);
    await appConn.query("DELETE FROM users WHERE id = ?", [testUserId]);
    await appConn.end();
  });

  it("POST /api/auth/merge-guest reassigns guest playground to user and returns mergedCount 1", async () => {
    const guestId = crypto.randomUUID();
    const playgroundId = crypto.randomUUID();
    const schemaName = `play_${crypto.randomBytes(6).toString("hex")}`;
    const now = formatUtcDateTime(new Date());

    // Insert guest playground
    await appConn.query(
      `INSERT INTO playgrounds (id, owner_type, owner_id, schema_name, created_at, last_used_at)
       VALUES (?, 'guest', ?, ?, ?, ?)`,
      [playgroundId, guestId, schemaName, now, now]
    );

    // Call merge-guest with user session and guest_id cookie
    const req = new Request(`${env.APP_BASE_URL}/api/auth/merge-guest`, {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/json",
        cookie: `${userSessionCookie}; guest_id=${guestId}`,
      },
      body: JSON.stringify({}),
    });

    const res = await mergeGuestHandler(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.mergedCount).toBe(1);

    // Verify cookie cleared
    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toContain("guest_id=;");

    // Verify DB updated: playground owned by user now
    const [rows] = await appConn.query<mysql.RowDataPacket[]>(
      "SELECT owner_type, owner_id FROM playgrounds WHERE id = ?",
      [playgroundId]
    );
    expect(rows[0].owner_type).toBe("user");
    expect(rows[0].owner_id).toBe(testUserId);

    // Calling a second time returns { mergedCount: 0 } and is not an error (Section 11B)
    const secondReq = new Request(`${env.APP_BASE_URL}/api/auth/merge-guest`, {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/json",
        cookie: `${userSessionCookie}; guest_id=${guestId}`,
      },
      body: JSON.stringify({}),
    });

    const secondRes = await mergeGuestHandler(secondReq);
    expect(secondRes.status).toBe(200);
    const secondBody = await secondRes.json();
    expect(secondBody.data.mergedCount).toBe(0);
  });

  it("POST /api/auth/merge-guest returns { mergedCount: 0 } when no guest_id cookie is sent", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/merge-guest`, {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/json",
        cookie: userSessionCookie,
      },
      body: JSON.stringify({}),
    });

    const res = await mergeGuestHandler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.mergedCount).toBe(0);
  });

  it("POST /api/auth/merge-guest requires authentication (401 for guests)", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/merge-guest`, {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/json",
        cookie: "guest_id=test-guest-uuid",
      },
      body: JSON.stringify({}),
    });

    const res = await mergeGuestHandler(req);
    expect(res.status).toBe(401);
  });

  it("POST /api/auth/merge-guest merges localStorage question & playground drafts without overwriting newer account drafts", async () => {
    const accountNewerTime = new Date(Date.now() - 10_000);
    const localOlderIso = new Date(Date.now() - 60_000).toISOString();
    const accountOlderTime = new Date(Date.now() - 60_000);
    const localNewerIso = new Date(Date.now() - 5_000).toISOString();

    // Seed: select-all-departments has NEWER account draft; distinct-airline-categories has OLDER account draft
    await appConn.query(
      `INSERT INTO user_drafts (user_id, question_id, draft_text, updated_at)
       VALUES (?, 'select-all-departments', 'SELECT id FROM departments; -- account newer', ?),
              (?, 'distinct-airline-categories', 'SELECT category FROM airlines; -- account older', ?)
       ON DUPLICATE KEY UPDATE draft_text = VALUES(draft_text), updated_at = VALUES(updated_at)`,
      [
        testUserId,
        formatUtcDateTime(accountNewerTime),
        testUserId,
        formatUtcDateTime(accountOlderTime),
      ]
    );

    // Ensure select-airline-destinations already has an account draft to verify undated null never overwrites
    await appConn.query(
      `INSERT INTO user_drafts (user_id, question_id, draft_text, updated_at)
       VALUES (?, 'select-airline-destinations', 'SELECT destination FROM flights; -- saved', ?)
       ON DUPLICATE KEY UPDATE draft_text = VALUES(draft_text), updated_at = VALUES(updated_at)`,
      [testUserId, formatUtcDateTime(accountOlderTime)]
    );

    const req = new Request(`${env.APP_BASE_URL}/api/auth/merge-guest`, {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/json",
        cookie: userSessionCookie,
      },
      body: JSON.stringify({
        drafts: [
          // Older than account draft -> MUST NOT overwrite
          {
            key: "select-all-departments",
            draftText: "SELECT * FROM stale_guest;",
            updatedAt: localOlderIso,
          },
          // Newer than account draft -> MUST overwrite
          {
            key: "distinct-airline-categories",
            draftText: "SELECT DISTINCT category FROM airlines;",
            updatedAt: localNewerIso,
          },
          // Playground draft where account has no row -> MUST insert
          {
            key: "__playground__",
            draftText: "CREATE TABLE merged_notes (id INT);",
            updatedAt: localNewerIso,
          },
          // Undated draft when account draft already exists -> MUST NOT overwrite
          {
            key: "select-airline-destinations",
            draftText: "SELECT 1;",
            updatedAt: null,
          },
          // Unknown question key -> MUST be ignored safely
          {
            key: "nonexistent-fake-slug-xyz",
            draftText: "DROP TABLE users;",
            updatedAt: localNewerIso,
          },
        ],
      }),
    });

    const res = await mergeGuestHandler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    // distinct-airline-categories (updated) + __playground__ (inserted) = 2 merged; select-all-departments + select-airline-destinations + nonexistent = 3 skipped
    expect(body.data.mergedDrafts).toBe(2);
    expect(body.data.skippedDrafts).toBe(3);

    const [rows] = await appConn.query<mysql.RowDataPacket[]>(
      "SELECT question_id, draft_text FROM user_drafts WHERE user_id = ?",
      [testUserId]
    );
    const map = new Map(rows.map((r) => [String(r.question_id), String(r.draft_text)]));

    expect(map.get("select-all-departments")).toBe(
      "SELECT id FROM departments; -- account newer"
    );
    expect(map.get("select-airline-destinations")).toBe(
      "SELECT destination FROM flights; -- saved"
    );
    expect(map.get("distinct-airline-categories")).toBe(
      "SELECT DISTINCT category FROM airlines;"
    );
    expect(map.get("__playground__")).toBe("CREATE TABLE merged_notes (id INT);");
    expect(map.has("nonexistent-fake-slug-xyz")).toBe(false);
  });
});
