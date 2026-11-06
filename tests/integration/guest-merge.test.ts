import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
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
});
