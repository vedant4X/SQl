import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import crypto from "node:crypto";
import { env } from "@/server/env";
import { POST as registerHandler } from "@/app/api/auth/register/route";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as logoutHandler } from "@/app/api/auth/logout/route";
import { GET as meHandler } from "@/app/api/auth/me/route";
import { POST as forgotHandler } from "@/app/api/auth/forgot/route";
import { POST as resetHandler } from "@/app/api/auth/reset/route";
import { POST as mergeGuestHandler } from "@/app/api/auth/merge-guest/route";
import { getLastSentEmail, clearSentEmails } from "@/server/email";
import { createSession, hashToken } from "@/server/auth/session";
import { hashOtpCode } from "@/server/auth/reset";
import { formatUtcDateTime } from "@/server/db";
import { usePasswordAuth } from "../fixtures/password-auth";

describe("Auth Lifecycle & Session Integration Tests (Section 6 & 7A)", () => {
  usePasswordAuth();
  let appConn: mysql.Connection;
  const testEmail = `learner-${crypto.randomUUID()}@test-auth.dev`;
  const testUsername = `user_${crypto.randomUUID().slice(0, 8)}`;
  const testPassword = "Password123!";
  const testDisplayName = "Marie Curie";
  const testIp = `10.1.${Math.floor(Math.random() * 200 + 1)}.${Math.floor(Math.random() * 200 + 1)}`;
  let sessionCookie = "";

  function reqHeaders(extra: Record<string, string> = {}) {
    return {
      origin: env.APP_BASE_URL,
      "content-type": "application/json",
      "x-forwarded-for": testIp,
      ...extra,
    };
  }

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

    await appConn.query("DELETE FROM rate_limits WHERE `key` LIKE ? OR `key` LIKE ?", [
      `%${testIp}%`,
      `%${testEmail}%`,
    ]);
    clearSentEmails();
    // Configure email provider to file for testing
    (env as { EMAIL_PROVIDER: string }).EMAIL_PROVIDER = "file";
  });

  afterAll(async () => {
    await appConn.query("DELETE FROM users WHERE email LIKE '%@test-auth.dev'");
    await appConn.end();
    clearSentEmails();
  });

  it("POST /api/auth/register: successfully creates account, settings, and session", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        email: testEmail,
        displayName: testDisplayName,
        username: testUsername,
        password: testPassword,
      }),
    });

    const res = await registerHandler(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.user.email).toBe(testEmail);
    expect(body.data.user.displayName).toBe(testDisplayName);
    expect(body.data.user.username).toBe(testUsername);
    expect(body.data.user.role).toBe("user");

    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toContain("quro_session=");
    expect(setCookie?.toLowerCase()).toContain("httponly");
    expect(setCookie?.toLowerCase()).toContain("samesite=lax");

    // Extract cookie value for subsequent tests
    const match = setCookie?.match(/quro_session=([^;]+)/);
    expect(match).not.toBeNull();
    sessionCookie = `quro_session=${match![1]}`;

    // Verify user_settings created
    const [settings] = await appConn.query<mysql.RowDataPacket[]>(
      "SELECT theme, practice_mode FROM user_settings WHERE user_id = ?",
      [body.data.user.id]
    );
    expect(settings.length).toBe(1);
    expect(settings[0].theme).toBe("dark");
  });

  it("POST /api/auth/register: duplicate email returns 409", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        email: testEmail,
        displayName: "Duplicate User",
        password: testPassword,
      }),
    });

    const res = await registerHandler(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.message).toContain("already exists");
  });

  it("POST /api/auth/register: duplicate username returns 409", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        email: `other-${crypto.randomUUID()}@test-auth.dev`,
        displayName: "Duplicate Username",
        username: testUsername,
        password: testPassword,
      }),
    });

    const res = await registerHandler(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.message).toContain("Username is already taken");
  });

  it("GET /api/auth/me: returns authenticated user data with valid session", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/me`, {
      method: "GET",
      headers: {
        cookie: sessionCookie,
      },
    });

    const res = await meHandler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.user).not.toBeNull();
    expect(body.data.user.email).toBe(testEmail);
  });

  it("GET /api/auth/me: returns { user: null } with 200 for visitor with no cookie", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/me`, {
      method: "GET",
    });

    const res = await meHandler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.user).toBeNull();
  });

  it("POST /api/auth/login: logs in via username and password", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        identifier: testUsername,
        password: testPassword,
      }),
    });

    const res = await loginHandler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.user.email).toBe(testEmail);
  });

  it("POST /api/auth/login: wrong password and nonexistent user return identical 401 error", async () => {
    // 1. Wrong password for existing user
    const reqWrongPwd = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        identifier: testEmail,
        password: "WrongPassword999!",
      }),
    });
    const resWrongPwd = await loginHandler(reqWrongPwd);
    expect(resWrongPwd.status).toBe(401);
    const bodyWrongPwd = await resWrongPwd.json();

    // 2. Nonexistent user
    const reqNonexistent = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        identifier: "nonexistent-user@test-auth.dev",
        password: "WrongPassword999!",
      }),
    });
    const resNonexistent = await loginHandler(reqNonexistent);
    expect(resNonexistent.status).toBe(401);
    const bodyNonexistent = await resNonexistent.json();

    // Responses must be completely indistinguishable (Section 6)
    expect(bodyWrongPwd.error.message).toBe(bodyNonexistent.error.message);
    expect(bodyWrongPwd.error.code).toBe(bodyNonexistent.error.code);
  });

  it("POST /api/auth/logout: revokes session in DB and clears cookie", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: reqHeaders({ cookie: sessionCookie }),
      body: JSON.stringify({}),
    });

    const res = await logoutHandler(req);
    expect(res.status).toBe(200);

    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toContain("quro_session=;");

    // Subsequent call to /api/auth/me with revoked token returns null
    const meReq = new Request(`${env.APP_BASE_URL}/api/auth/me`, {
      method: "GET",
      headers: { cookie: sessionCookie },
    });
    const meRes = await meHandler(meReq);
    const meBody = await meRes.json();
    expect(meBody.data.user).toBeNull();
  });

  it("Password Reset Flow: forgot sends code, reset updates password and revokes existing sessions", async () => {
    // 1. Log in to create a fresh active session
    const loginReq = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        identifier: testEmail,
        password: testPassword,
      }),
    });
    const loginRes = await loginHandler(loginReq);
    const loginMatch = loginRes.headers.get("set-cookie")?.match(/quro_session=([^;]+)/);
    const activeSessionCookie = `quro_session=${loginMatch![1]}`;

    // 2. Request forgot password code
    clearSentEmails();
    const forgotReq = new Request(`${env.APP_BASE_URL}/api/auth/forgot`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({ email: testEmail }),
    });
    const forgotRes = await forgotHandler(forgotReq);
    expect(forgotRes.status).toBe(200);

    const sentEmail = getLastSentEmail();
    expect(sentEmail).not.toBeNull();
    const code = sentEmail!.code;
    expect(code).toMatch(/^\d{6}$/);

    // 3. Reset password with invalid code -> fails
    const invalidResetReq = new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        email: testEmail,
        code: "000000",
        newPassword: "BrandNewPassword123!",
      }),
    });
    const invalidResetRes = await resetHandler(invalidResetReq);
    expect(invalidResetRes.status).toBe(400);

    // 4. Reset password with valid code -> succeeds
    const validResetReq = new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        email: testEmail,
        code,
        newPassword: "BrandNewPassword123!",
      }),
    });
    const validResetRes = await resetHandler(validResetReq);
    expect(validResetRes.status).toBe(200);

    // 5. Active session must have been revoked by password reset (Section 6 & 8)
    const meReq = new Request(`${env.APP_BASE_URL}/api/auth/me`, {
      headers: { cookie: activeSessionCookie },
    });
    const meRes = await meHandler(meReq);
    const meBody = await meRes.json();
    expect(meBody.data.user).toBeNull();

    // 6. Old password fails
    const oldLoginReq = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        identifier: testEmail,
        password: testPassword,
      }),
    });
    expect((await loginHandler(oldLoginReq)).status).toBe(401);

    // 7. New password succeeds
    const newLoginReq = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify({
        identifier: testEmail,
        password: "BrandNewPassword123!",
      }),
    });
    expect((await loginHandler(newLoginReq)).status).toBe(200);
  });

  it("Session expiry: expired session is rejected by /api/auth/me", async () => {
    const [users] = await appConn.query<mysql.RowDataPacket[]>(
      "SELECT id FROM users WHERE email_normalized = ? LIMIT 1",
      [testEmail.toLowerCase()]
    );
    const userId = users[0].id as string;
    const session = await createSession(userId, "expiry-test");

    // Backdate expires_at to the past
    const past = formatUtcDateTime(new Date(Date.now() - 60 * 1000));
    await appConn.query(
      "UPDATE sessions SET expires_at = ? WHERE token_hash = ?",
      [past, hashToken(session.token)]
    );

    const meReq = new Request(`${env.APP_BASE_URL}/api/auth/me`, {
      headers: { cookie: `quro_session=${session.token}` },
    });
    const meRes = await meHandler(meReq);
    const meBody = await meRes.json();
    expect(meBody.data.user).toBeNull();
  });

  it("Cookie flags: enforces Secure flag in production on session set, logout clear, and guest_id clear", async () => {
    const originalEnv = env.NODE_ENV;
    (env as { NODE_ENV: string }).NODE_ENV = "production";

    try {
      const loginRes = await loginHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/login`, {
          method: "POST",
          headers: reqHeaders(),
          body: JSON.stringify({
            identifier: testEmail,
            password: "BrandNewPassword123!",
          }),
        })
      );
      expect(loginRes.status).toBe(200);
      const loginCookie = loginRes.headers.get("set-cookie") || "";
      expect(loginCookie.toLowerCase()).toContain("httponly");
      expect(loginCookie.toLowerCase()).toContain("samesite=lax");
      expect(loginCookie.toLowerCase()).toContain("secure");

      const tokenMatch = loginCookie.match(/quro_session=([^;]+)/);
      const activeCookie = `quro_session=${tokenMatch![1]}`;

      const mergeRes = await mergeGuestHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/merge-guest`, {
          method: "POST",
          headers: reqHeaders({ cookie: `${activeCookie}; guest_id=${crypto.randomUUID()}` }),
          body: JSON.stringify({}),
        })
      );
      expect(mergeRes.status).toBe(200);
      const mergeSetCookie = mergeRes.headers.get("set-cookie") || "";
      expect(mergeSetCookie).toContain("guest_id=;");
      expect(mergeSetCookie.toLowerCase()).toContain("secure");

      const logoutRes = await logoutHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/logout`, {
          method: "POST",
          headers: reqHeaders({ cookie: activeCookie }),
          body: JSON.stringify({}),
        })
      );
      expect(logoutRes.status).toBe(200);
      const logoutSetCookie = logoutRes.headers.get("set-cookie") || "";
      expect(logoutSetCookie).toContain("quro_session=;");
      expect(logoutSetCookie.toLowerCase()).toContain("secure");
    } finally {
      (env as { NODE_ENV: string }).NODE_ENV = originalEnv;
    }
  });

  it("OTP security: blocks reuse, concurrent reuse, expired OTP, 5-attempt lockout, and superseded OTPs", async () => {
    const [users] = await appConn.query<mysql.RowDataPacket[]>(
      "SELECT id FROM users WHERE email_normalized = ? LIMIT 1",
      [testEmail.toLowerCase()]
    );
    const userId = users[0].id as string;

    const insertOtp = async (code: string, offsetMs: number) => {
      const id = crypto.randomUUID();
      const now = new Date();
      const exp = new Date(now.getTime() + offsetMs);
      await appConn.query(
        `INSERT INTO email_otps (id, user_id, purpose, code_hash, expires_at, attempts, consumed_at, created_at)
         VALUES (?, ?, 'password_reset', ?, ?, 0, NULL, ?)`,
        [id, userId, hashOtpCode(code), formatUtcDateTime(exp), formatUtcDateTime(now)]
      );
      return id;
    };

    // 1. Expired OTP rejected
    await appConn.query("UPDATE email_otps SET consumed_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND consumed_at IS NULL", [userId]);
    await insertOtp("111222", -60 * 1000);
    const expiredRes = await resetHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({
          email: testEmail,
          code: "111222",
          newPassword: "ExpiredOtpPassword1!",
        }),
      })
    );
    expect(expiredRes.status).toBe(400);

    // 2. Concurrent reuse: two simultaneous resets with same valid OTP -> exactly 1 succeeds
    await insertOtp("333444", 10 * 60 * 1000);
    const [r1, r2] = await Promise.all([
      resetHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
          method: "POST",
          headers: reqHeaders(),
          body: JSON.stringify({
            email: testEmail,
            code: "333444",
            newPassword: "ConcurrentPassword1!",
          }),
        })
      ),
      resetHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
          method: "POST",
          headers: reqHeaders(),
          body: JSON.stringify({
            email: testEmail,
            code: "333444",
            newPassword: "ConcurrentPassword2!",
          }),
        })
      ),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 400]);

    // 3. Reusing already-consumed OTP -> rejected
    const reuseRes = await resetHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({
          email: testEmail,
          code: "333444",
          newPassword: "ReusePassword1!",
        }),
      })
    );
    expect(reuseRes.status).toBe(400);

    // 4. 5 wrong attempts lock out OTP even on 6th valid code
    await insertOtp("555666", 10 * 60 * 1000);
    for (let i = 0; i < 5; i++) {
      const badRes = await resetHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
          method: "POST",
          headers: reqHeaders(),
          body: JSON.stringify({
            email: testEmail,
            code: "999999",
            newPassword: "LockedOutPassword1!",
          }),
        })
      );
      expect(badRes.status).toBe(400);
    }
    const lockedRes = await resetHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({
          email: testEmail,
          code: "555666",
          newPassword: "LockedOutPassword1!",
        }),
      })
    );
    expect(lockedRes.status).toBe(400);

    // 5. Issuing a new OTP via forgot invalidates previous unconsumed OTP
    const oldOtpId = await insertOtp("777888", 10 * 60 * 1000);
    await appConn.query("DELETE FROM rate_limits WHERE `key` LIKE ?", [`forgot:%`]);
    const forgot2 = await forgotHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/forgot`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({ email: testEmail }),
      })
    );
    expect(forgot2.status).toBe(200);
    const [oldOtpRows] = await appConn.query<mysql.RowDataPacket[]>(
      "SELECT consumed_at FROM email_otps WHERE id = ?",
      [oldOtpId]
    );
    expect(oldOtpRows[0].consumed_at).not.toBeNull();
  }, 20000);

  it("Account enumeration: forgot and reset responses are identical for existing vs non-existing accounts", async () => {
    await appConn.query("DELETE FROM rate_limits WHERE `key` LIKE ?", [`forgot:%`]);

    const forgotExisting = await forgotHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/forgot`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({ email: testEmail }),
      })
    );
    const forgotMissing = await forgotHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/forgot`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({ email: `nobody-${crypto.randomUUID()}@test-auth.dev` }),
      })
    );
    expect(forgotExisting.status).toBe(200);
    expect(forgotMissing.status).toBe(200);
    expect(await forgotExisting.json()).toEqual(await forgotMissing.json());

    const resetExistingWrong = await resetHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({
          email: testEmail,
          code: "000001",
          newPassword: "EnumCheckPassword1!",
        }),
      })
    );
    const resetMissing = await resetHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
        method: "POST",
        headers: reqHeaders(),
        body: JSON.stringify({
          email: `nobody-${crypto.randomUUID()}@test-auth.dev`,
          code: "000001",
          newPassword: "EnumCheckPassword1!",
        }),
      })
    );
    expect(resetExistingWrong.status).toBe(400);
    expect(resetMissing.status).toBe(400);
    const bodyA = await resetExistingWrong.json();
    const bodyB = await resetMissing.json();
    expect(bodyA.error.code).toBe(bodyB.error.code);
    expect(bodyA.error.message).toBe(bodyB.error.message);
  });

  it("Email delivery failure on forgot returns generic 200 without leaving active OTP or leaking existence", async () => {
    await appConn.query("DELETE FROM rate_limits WHERE `key` LIKE ?", [`forgot:%`]);
    const origProvider = env.EMAIL_PROVIDER;
    const origKey = env.EMAIL_API_KEY;
    const origFetch = globalThis.fetch;

    try {
      (env as { EMAIL_PROVIDER: string }).EMAIL_PROVIDER = "resend";
      (env as { EMAIL_API_KEY?: string }).EMAIL_API_KEY = "re_test_key_mock";
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ statusCode: 422, message: "Invalid recipient" }), {
          status: 422,
        })) as typeof fetch;

      const res = await forgotHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/forgot`, {
          method: "POST",
          headers: reqHeaders(),
          body: JSON.stringify({ email: testEmail }),
        })
      );
      expect(res.status).toBe(200);

      const [userRows] = await appConn.query<mysql.RowDataPacket[]>(
        "SELECT id FROM users WHERE email = ?",
        [testEmail]
      );
      const [unconsumed] = await appConn.query<mysql.RowDataPacket[]>(
        "SELECT id FROM email_otps WHERE user_id = ? AND consumed_at IS NULL",
        [userRows[0].id]
      );
      expect(unconsumed).toHaveLength(0);
    } finally {
      (env as { EMAIL_PROVIDER: string }).EMAIL_PROVIDER = origProvider;
      (env as { EMAIL_API_KEY?: string }).EMAIL_API_KEY = origKey;
      globalThis.fetch = origFetch;
      await appConn.query("DELETE FROM rate_limits WHERE `key` LIKE ?", [`forgot:%`]);
    }
  });
});
