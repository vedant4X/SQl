import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import crypto from "node:crypto";
import { env } from "@/server/env";
import { HOSTILE_STRINGS } from "../fixtures/hostile-strings";
import { POST as registerHandler } from "@/app/api/auth/register/route";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as resetHandler } from "@/app/api/auth/reset/route";
import { usePasswordAuth } from "../fixtures/password-auth";

describe("Auth Hostile Input & Boundary Suite (Section 6A & 18)", () => {
  usePasswordAuth();
  let appConn: mysql.Connection;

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

    await appConn.query("DELETE FROM users WHERE email LIKE '%@test-hostile-auth.dev'");
  });

  afterAll(async () => {
    await appConn.query("DELETE FROM users WHERE email LIKE '%@test-hostile-auth.dev'");
    await appConn.end();
  });

  async function getUserCount(): Promise<number> {
    const [rows] = await appConn.query<mysql.RowDataPacket[]>(
      "SELECT COUNT(*) as cnt FROM users WHERE email LIKE '%@test-hostile-auth.dev'"
    );
    return rows[0].cnt;
  }

  it("SQL injection strings in register & login are safely handled, never return 500", async () => {
    const initialCount = await getUserCount();

    // 1. SQL injection in email
    const req1 = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: HOSTILE_STRINGS.sqlInjectionQuote,
        displayName: "Safe User",
        password: "ValidPassword123!",
      }),
    });
    const res1 = await registerHandler(req1);
    expect(res1.status).toBe(400); // Rejected by validation

    // 2. SQL injection in password registers safely with ? placeholder
    const emailSafe = `sqli-${crypto.randomUUID()}@test-hostile-auth.dev`;
    const req2 = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: emailSafe,
        displayName: "SQLI Password User",
        // Password with ' OR '1'='1 (must register and log in safely per Section 6A)
        password: "' OR '1'='1a1",
      }),
    });
    const res2 = await registerHandler(req2);
    expect(res2.status).toBe(201);

    // Login with exact SQL injection password
    const loginReq = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        identifier: emailSafe,
        password: "' OR '1'='1a1",
      }),
    });
    const loginRes = await loginHandler(loginReq);
    expect(loginRes.status).toBe(200);

    // Verify row count increased by exactly 1 (only the valid account created)
    const finalCount = await getUserCount();
    expect(finalCount).toBe(initialCount + 1);
  });

  it("NUL characters in any field are rejected with 400, never 500", async () => {
    const req = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: `nul-${crypto.randomUUID()}@test-hostile-auth.dev`,
        displayName: `NUL\0User`,
        password: "Password123!",
      }),
    });
    const res = await registerHandler(req);
    expect(res.status).toBe(400);
  });

  it("Password with leading and trailing spaces logs in only with identical spaces", async () => {
    const email = `spaces-${crypto.randomUUID()}@test-hostile-auth.dev`;
    const passwordWithSpaces = "   SpacedPassword123!   ";

    // Register with spaced password
    const regReq = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email,
        displayName: "Space User",
        password: passwordWithSpaces,
      }),
    });
    const regRes = await registerHandler(regReq);
    expect(regRes.status).toBe(201);

    // Login with trimmed password -> MUST FAIL with 401
    const failLoginReq = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        identifier: email,
        password: passwordWithSpaces.trim(),
      }),
    });
    const failLoginRes = await loginHandler(failLoginReq);
    expect(failLoginRes.status).toBe(401);

    // Login with exact spaces -> SUCCEEDS with 200
    const passLoginReq = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        identifier: email,
        password: passwordWithSpaces,
      }),
    });
    const passLoginRes = await loginHandler(passLoginReq);
    expect(passLoginRes.status).toBe(200);
  });

  it("Duplicate prevention: 'Admin' then 'admin' returns 409, fullwidth 'Ａdmin' returns 409", async () => {
    const rawUsername = `Admin_${crypto.randomUUID().slice(0, 4)}`;

    // 1. Register with initial case
    const reg1 = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: `admin1-${crypto.randomUUID()}@test-hostile-auth.dev`,
        displayName: "Admin User",
        username: rawUsername,
        password: "Password123!",
      }),
    });
    expect((await registerHandler(reg1)).status).toBe(201);

    // 2. Register lowercase variant -> 409
    const reg2 = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: `admin2-${crypto.randomUUID()}@test-hostile-auth.dev`,
        displayName: "Admin User 2",
        username: rawUsername.toLowerCase(),
        password: "Password123!",
      }),
    });
    expect((await registerHandler(reg2)).status).toBe(409);

    // 3. Register fullwidth variant 'Ａ' -> 409 (Section 6A NFKC collision)
    const fullwidthUsername = rawUsername.replace(/^A/, "Ａ");
    const reg3 = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: `admin3-${crypto.randomUUID()}@test-hostile-auth.dev`,
        displayName: "Admin User 3",
        username: fullwidthUsername,
        password: "Password123!",
      }),
    });
    expect((await registerHandler(reg3)).status).toBe(409);
  });

  it("Display name with XSS payload and emoji saves and is returned safely", async () => {
    const email = `xss-${crypto.randomUUID()}@test-hostile-auth.dev`;
    const xssName = `<img src=x onerror=alert(1)> ${HOSTILE_STRINGS.emojiWithZwj}`;

    const reg = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email,
        displayName: xssName,
        password: "Password123!",
      }),
    });

    const res = await registerHandler(reg);
    expect(res.status).toBe(201);
    const body = await res.json();
    // Returned verbatim as safe plain text, not evaluated or stripped into empty string
    expect(body.data.user.displayName).toBe(xssName);
  });

  it("Password boundary: 72 bytes accepted, 76 bytes rejected on register and reset", async () => {
    const valid72 = "🚀".repeat(17) + "A1!!"; // 17 * 4 + 4 = 72 bytes
    const invalid76 = "🚀".repeat(18) + "A1!!"; // 18 * 4 + 4 = 76 bytes

    // 72 bytes on register -> 201
    const reg72 = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: `pwd72-${crypto.randomUUID()}@test-hostile-auth.dev`,
        displayName: "72 Byte User",
        password: valid72,
      }),
    });
    expect((await registerHandler(reg72)).status).toBe(201);

    // 76 bytes on register -> 400
    const reg76 = new Request(`${env.APP_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: `pwd76-${crypto.randomUUID()}@test-hostile-auth.dev`,
        displayName: "76 Byte User",
        password: invalid76,
      }),
    });
    expect((await registerHandler(reg76)).status).toBe(400);

    // 76 bytes on reset -> 400
    const reset76 = new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
      method: "POST",
      headers: { origin: env.APP_BASE_URL, "content-type": "application/json" },
      body: JSON.stringify({
        email: `pwd72@test-hostile-auth.dev`,
        code: "123456",
        newPassword: invalid76,
      }),
    });
    expect((await resetHandler(reset76)).status).toBe(400);
  });
});
