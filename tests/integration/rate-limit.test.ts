import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import crypto from "node:crypto";
import { env } from "@/server/env";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as registerHandler } from "@/app/api/auth/register/route";
import { POST as forgotHandler } from "@/app/api/auth/forgot/route";
import { POST as resetHandler } from "@/app/api/auth/reset/route";
import { usePasswordAuth } from "../fixtures/password-auth";

describe("Rate Limiting Integration Tests (Section 6 & 18)", () => {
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
  });

  afterAll(async () => {
    await appConn.query(
      "DELETE FROM rate_limits WHERE `key` LIKE 'test:%' OR `key` LIKE 'login:%' OR `key` LIKE 'register:%' OR `key` LIKE 'forgot:%' OR `key` LIKE 'reset:%'"
    );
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

  it("POST /api/auth/forgot, /register, and /reset enforce rate limits and return 429", async () => {
    const forgotIp = `198.51.100.${Math.floor(Math.random() * 100 + 10)}`;
    const forgotEmail = `forgot_rl_${crypto.randomUUID().slice(0, 8)}@test.dev`;

    for (let i = 0; i < 3; i++) {
      const res = await forgotHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/forgot`, {
          method: "POST",
          headers: {
            origin: env.APP_BASE_URL,
            "content-type": "application/json",
            "x-forwarded-for": forgotIp,
          },
          body: JSON.stringify({ email: forgotEmail }),
        })
      );
      expect(res.status).toBe(200);
    }

    const forgot429 = await forgotHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/forgot`, {
        method: "POST",
        headers: {
          origin: env.APP_BASE_URL,
          "content-type": "application/json",
          "x-forwarded-for": forgotIp,
        },
        body: JSON.stringify({ email: forgotEmail }),
      })
    );
    expect(forgot429.status).toBe(429);
    expect(forgot429.headers.get("retry-after")).not.toBeNull();

    // Register IP rate limit (20/hr)
    const regIp = `198.51.100.${Math.floor(Math.random() * 100 + 120)}`;
    for (let i = 0; i < 20; i++) {
      await registerHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/register`, {
          method: "POST",
          headers: {
            origin: env.APP_BASE_URL,
            "content-type": "application/json",
            "x-forwarded-for": regIp,
          },
          body: JSON.stringify({ email: "bad" }),
        })
      );
    }
    const reg429 = await registerHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: {
          origin: env.APP_BASE_URL,
          "content-type": "application/json",
          "x-forwarded-for": regIp,
        },
        body: JSON.stringify({ email: "bad" }),
      })
    );
    expect(reg429.status).toBe(429);

    // Reset IP rate limit (20/15m)
    const resetIp = `203.0.113.${Math.floor(Math.random() * 100 + 10)}`;
    for (let i = 0; i < 20; i++) {
      await resetHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
          method: "POST",
          headers: {
            origin: env.APP_BASE_URL,
            "content-type": "application/json",
            "x-forwarded-for": resetIp,
          },
          body: JSON.stringify({ email: "x@test.dev", code: "000000", newPassword: "Password123!" }),
        })
      );
    }
    const reset429 = await resetHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/reset`, {
        method: "POST",
        headers: {
          origin: env.APP_BASE_URL,
          "content-type": "application/json",
          "x-forwarded-for": resetIp,
        },
        body: JSON.stringify({ email: "x@test.dev", code: "000000", newPassword: "Password123!" }),
      })
    );
    expect(reset429.status).toBe(429);
  }, 20000);

  it("IP spoofing resistance: TRUST_PROXY=false ignores X-Forwarded-For and TRUST_PROXY=true uses last proxy hop only", async () => {
    const originalTrust = env.TRUST_PROXY;

    // 1. TRUST_PROXY=true: attacker rotates first XFF hop, last hop stays constant -> hits 20/15m IP limit
    (env as { TRUST_PROXY: boolean }).TRUST_PROXY = true;
    const realProxyIp = `203.0.113.${Math.floor(Math.random() * 80 + 150)}`;
    try {
      for (let i = 0; i < 20; i++) {
        await loginHandler(
          new Request(`${env.APP_BASE_URL}/api/auth/login`, {
            method: "POST",
            headers: {
              origin: env.APP_BASE_URL,
              "content-type": "application/json",
              "x-forwarded-for": `1.2.3.${i}, ${realProxyIp}`,
            },
            body: JSON.stringify({
              identifier: `spoof_${i}@test.dev`,
              password: "InvalidPassword123!",
            }),
          })
        );
      }

      const spoofedBlocked = await loginHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/login`, {
          method: "POST",
          headers: {
            origin: env.APP_BASE_URL,
            "content-type": "application/json",
            "x-forwarded-for": `9.9.9.9, ${realProxyIp}`,
          },
          body: JSON.stringify({
            identifier: "spoof_final@test.dev",
            password: "InvalidPassword123!",
          }),
        })
      );
      expect(spoofedBlocked.status).toBe(429);

      // 2. TRUST_PROXY=false: X-Forwarded-For and X-Real-IP are completely ignored (falls back to 127.0.0.1)
      (env as { TRUST_PROXY: boolean }).TRUST_PROXY = false;
      await appConn.query("DELETE FROM rate_limits WHERE `key` = 'login:ip:127.0.0.1'");

      for (let i = 0; i < 20; i++) {
        await loginHandler(
          new Request(`${env.APP_BASE_URL}/api/auth/login`, {
            method: "POST",
            headers: {
              origin: env.APP_BASE_URL,
              "content-type": "application/json",
              "x-forwarded-for": `10.20.30.${i}`,
              "x-real-ip": `10.20.40.${i}`,
            },
            body: JSON.stringify({
              identifier: `noproxy_${i}@test.dev`,
              password: "InvalidPassword123!",
            }),
          })
        );
      }

      const noProxyBlocked = await loginHandler(
        new Request(`${env.APP_BASE_URL}/api/auth/login`, {
          method: "POST",
          headers: {
            origin: env.APP_BASE_URL,
            "content-type": "application/json",
            "x-forwarded-for": "8.8.8.8",
          },
          body: JSON.stringify({
            identifier: "noproxy_final@test.dev",
            password: "InvalidPassword123!",
          }),
        })
      );
      expect(noProxyBlocked.status).toBe(429);
    } finally {
      await appConn.query("DELETE FROM rate_limits WHERE `key` = 'login:ip:127.0.0.1'");
      (env as { TRUST_PROXY: boolean }).TRUST_PROXY = originalTrust;
    }
  }, 30000);

  it("hashes keys longer than 180 chars cleanly without ER_DATA_TOO_LONG", async () => {
    const longKey = `test:long:${"a".repeat(240)}`;
    const first = await checkRateLimit(longKey, 2, 60);
    const second = await checkRateLimit(longKey, 2, 60);
    const third = await checkRateLimit(longKey, 2, 60);
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    await appConn.query("DELETE FROM rate_limits WHERE `key` LIKE 'h:%'");
  });
});
