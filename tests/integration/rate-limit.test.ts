import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import crypto from "node:crypto";
import { env } from "@/server/env";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { POST as loginHandler } from "@/app/api/auth/login/route";

describe("Rate Limiting Integration Tests (Section 6 & 18)", () => {
  let appConn: mysql.Connection;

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
  });

  afterAll(async () => {
    await appConn.query("DELETE FROM rate_limits WHERE `key` LIKE 'test:%' OR `key` LIKE 'login:%'");
    await appConn.end();
  });

  it("enforces fixed window limit and returns retryAfter", async () => {
    const testKey = `test:limit:${crypto.randomUUID()}`;
    const limit = 3;
    const windowSeconds = 60;

    // First 3 calls allowed
    expect((await checkRateLimit(testKey, limit, windowSeconds)).allowed).toBe(true);
    expect((await checkRateLimit(testKey, limit, windowSeconds)).allowed).toBe(true);
    expect((await checkRateLimit(testKey, limit, windowSeconds)).allowed).toBe(true);

    // 4th call must be blocked with retryAfter
    const fourth = await checkRateLimit(testKey, limit, windowSeconds);
    expect(fourth.allowed).toBe(false);
    expect(fourth.retryAfter).toBeGreaterThan(0);
    expect(fourth.retryAfter).toBeLessThanOrEqual(windowSeconds);
  });

  it("POST /api/auth/login returns 429 when rate limit is exceeded", async () => {
    const testIp = `192.0.2.${Math.floor(Math.random() * 200 + 10)}`;
    const testUser = `rate_limited_${crypto.randomUUID().slice(0, 8)}@test.dev`;

    // Fire 10 login attempts to exceed identifier limit (10 per 15m)
    for (let i = 0; i < 10; i++) {
      const req = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          origin: env.APP_BASE_URL,
          "content-type": "application/json",
          "x-forwarded-for": testIp,
        },
        body: JSON.stringify({
          identifier: testUser,
          password: "InvalidPassword123!",
        }),
      });
      const res = await loginHandler(req);
      // First 10 get 401 invalid credentials
      expect(res.status).toBe(401);
    }

    // 11th call exceeds rate limit -> returns 429 with Retry-After header
    const reqExceeded = new Request(`${env.APP_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/json",
        "x-forwarded-for": testIp,
      },
      body: JSON.stringify({
        identifier: testUser,
        password: "InvalidPassword123!",
      }),
    });
    const resExceeded = await loginHandler(reqExceeded);
    expect(resExceeded.status).toBe(429);
    expect(resExceeded.headers.get("retry-after")).not.toBeNull();
  }, 20000);
});
