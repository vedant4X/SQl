import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { acquireExecutionSlot } from "@/server/judge/semaphore";
import { signGradingOutcome, verifyGradingOutcome } from "@/server/judge/signature";
import { validateStudentSql, SqlValidationError } from "@/server/judge/validator";
import {
  extractSessionTokenFromHeader,
  getSessionCookieName,
  HOST_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/server/auth/session";
import { env } from "@/server/env";

describe("Security Hardening Unit Tests", () => {
  it("enforces bounded per-owner concurrency slots and releases cleanly", () => {
    const owner = "test-owner-slot";
    const s1 = acquireExecutionSlot(owner, 2, 12);
    const s2 = acquireExecutionSlot(owner, 2, 12);
    const s3 = acquireExecutionSlot(owner, 2, 12);

    expect(s1).not.toBeNull();
    expect(s2).not.toBeNull();
    expect(s3).toBeNull();

    s1!.release();
    const s4 = acquireExecutionSlot(owner, 2, 12);
    expect(s4).not.toBeNull();

    s2!.release();
    s4!.release();
  });

  it("signs and verifies grading outcomes via HMAC-SHA256 and rejects tampering", () => {
    const payload = {
      userId: "u-123",
      questionSlug: "select-all-departments",
      submissionId: "11111111-1111-1111-1111-111111111111",
      verdict: "correct" as const,
      passed: 3,
      total: 3,
      runtimeMs: 12,
      xpAwarded: 20,
    };

    const sig = signGradingOutcome(payload);
    expect(verifyGradingOutcome(payload, sig)).toBe(true);
    expect(verifyGradingOutcome({ ...payload, xpAwarded: 200 }, sig)).toBe(false);
    expect(verifyGradingOutcome({ ...payload, userId: "u-999" }, sig)).toBe(false);
    expect(verifyGradingOutcome(payload, "tampered")).toBe(false);
  });

  it("rejects unbalanced parentheses and smuggling in validateStudentSql", () => {
    expect(() => validateStudentSql("SELECT (1")).toThrow(SqlValidationError);
    expect(() => validateStudentSql("SELECT 1)")).toThrow(SqlValidationError);
    expect(() => validateStudentSql("SELECT /*!50000 1 */")).toThrow(SqlValidationError);
    expect(() => validateStudentSql("SELECT * FROM ds_employeedb_hidden1.departments")).toThrow(
      SqlValidationError
    );
  });

  it("selects __Host-quro_session only on HTTPS and parses both session cookie names", () => {
    const original = env.APP_BASE_URL;
    try {
      env.APP_BASE_URL = "https://quro-sql.vercel.app";
      expect(getSessionCookieName()).toBe(HOST_SESSION_COOKIE_NAME);

      env.APP_BASE_URL = "http://localhost:3000";
      expect(getSessionCookieName()).toBe(SESSION_COOKIE_NAME);

      expect(extractSessionTokenFromHeader(`${HOST_SESSION_COOKIE_NAME}=abc123; other=1`)).toBe(
        "abc123"
      );
      expect(extractSessionTokenFromHeader(`${SESSION_COOKIE_NAME}=xyz789`)).toBe("xyz789");
    } finally {
      env.APP_BASE_URL = original;
    }
  });

  it("middleware attaches CSP-Report-Only with nonce, X-Frame-Options, nosniff, and HSTS on HTTPS", () => {
    const req = new NextRequest("https://quro-sql.vercel.app/curriculum", {
      headers: { "x-forwarded-proto": "https" },
    });
    const res = middleware(req);

    const csp = res.headers.get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=63072000");
  });
});
