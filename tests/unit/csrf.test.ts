import { describe, it, expect } from "vitest";
import { validateCsrf } from "@/server/auth/csrf";
import { env } from "@/server/env";

describe("CSRF Protection Unit Tests (Section 6)", () => {
  it("allows safe GET, HEAD, and OPTIONS requests without body or origin", () => {
    const getReq = new Request("http://localhost:3000/api/auth/me", { method: "GET" });
    expect(validateCsrf(getReq).valid).toBe(true);

    const headReq = new Request("http://localhost:3000/api/auth/me", { method: "HEAD" });
    expect(validateCsrf(headReq).valid).toBe(true);

    const optReq = new Request("http://localhost:3000/api/auth/me", { method: "OPTIONS" });
    expect(validateCsrf(optReq).valid).toBe(true);
  });

  it("rejects POST/PATCH/DELETE without Content-Type: application/json with 403", () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const res = validateCsrf(req);
    expect(res.valid).toBe(false);
    expect(res.status).toBe(403);
    expect(res.error).toContain("application/json");
  });

  it("rejects POST/PATCH/DELETE with mismatched Origin with 403", () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        origin: "https://evil-attacker-site.com",
        "content-type": "application/json",
      },
    });

    const res = validateCsrf(req);
    expect(res.valid).toBe(false);
    expect(res.status).toBe(403);
    expect(res.error).toContain("Origin");
  });

  it("accepts POST with matching Origin and application/json", () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        origin: env.APP_BASE_URL,
        "content-type": "application/json",
      },
    });

    const res = validateCsrf(req);
    expect(res.valid).toBe(true);
  });

  it("accepts POST with matching Referer when Origin is omitted", () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        referer: `${env.APP_BASE_URL}/login`,
        "content-type": "application/json; charset=utf-8",
      },
    });

    const res = validateCsrf(req);
    expect(res.valid).toBe(true);
  });

  it("rejects POST with mismatched Referer when Origin is omitted", () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        referer: "https://evil-attacker-site.com/phish",
        "content-type": "application/json",
      },
    });

    const res = validateCsrf(req);
    expect(res.valid).toBe(false);
    expect(res.status).toBe(403);
  });
});
