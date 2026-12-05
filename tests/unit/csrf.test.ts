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

  it("allows exact VERCEL_URL / VERCEL_BRANCH_URL only in Vercel preview and rejects third-party vercel.app origins", () => {
    const prevVercel = process.env.VERCEL;
    const prevEnv = process.env.VERCEL_ENV;
    const prevUrl = process.env.VERCEL_URL;
    const prevBranch = process.env.VERCEL_BRANCH_URL;

    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_URL = "quro-abc123-vj-97c4.vercel.app";
    process.env.VERCEL_BRANCH_URL = "quro-git-master-vj-97c4.vercel.app";

    try {
      const okPreview = validateCsrf(
        new Request("https://quro-abc123-vj-97c4.vercel.app/api/auth/login", {
          method: "POST",
          headers: {
            origin: "https://quro-abc123-vj-97c4.vercel.app",
            "content-type": "application/json",
          },
        })
      );
      expect(okPreview.valid).toBe(true);

      const thirdPartyVercel = validateCsrf(
        new Request("https://quro-abc123-vj-97c4.vercel.app/api/auth/login", {
          method: "POST",
          headers: {
            origin: "https://attacker-preview.vercel.app",
            "content-type": "application/json",
          },
        })
      );
      expect(thirdPartyVercel.valid).toBe(false);
      expect(thirdPartyVercel.status).toBe(403);
    } finally {
      process.env.VERCEL = prevVercel;
      process.env.VERCEL_ENV = prevEnv;
      process.env.VERCEL_URL = prevUrl;
      process.env.VERCEL_BRANCH_URL = prevBranch;
    }
  });
});
