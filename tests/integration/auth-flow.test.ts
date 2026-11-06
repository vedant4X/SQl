import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import crypto from "node:crypto";
import { env } from "@/server/env";
import { POST as registerHandler } from "@/app/api/auth/register/route";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as logoutHandler } from "@/app/api/auth/logout/route";
import { GET as meHandler } from "@/app/api/auth/me/route";
import { POST as forgotHandler } from "@/app/api/auth/forgot/route";
import { POST as resetHandler } from "@/app/api/auth/reset/route";
import { getLastSentEmail, clearSentEmails } from "@/server/email";

describe("Auth Lifecycle & Session Integration Tests (Section 6 & 7A)", () => {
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
});
