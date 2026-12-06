import { describe, it, expect } from "vitest";
import { GET as healthHandler } from "@/app/api/health/route";

describe("GET /api/health Integration Test", () => {
  it("returns secret-free boolean checks and no-store header", async () => {
    const res = await healthHandler();
    expect([200, 503]).toContain(res.status);
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const rawText = await res.text();
    const json = JSON.parse(rawText);

    expect(typeof json.ok).toBe("boolean");
    expect(json.checks).toBeDefined();
    expect(json.checks.dbReachable).toBe(true);
    expect(typeof json.checks.sslActive).toBe("boolean");
    expect(typeof json.checks.mysqlVersionOk).toBe("boolean");
    expect(json.checks.emailConfigured).toBe(true);
    expect(json.checks.migrationsApplied).toBe(true);

    // Ensure no secret values or env strings leak
    expect(rawText).not.toContain("MYSQL_");
    expect(rawText).not.toContain("SECRET");
    expect(rawText).not.toContain("PASSWORD");
  });
});
