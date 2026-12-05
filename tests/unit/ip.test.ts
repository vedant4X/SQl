import { describe, it, expect } from "vitest";
import { getClientIp } from "@/server/auth/ip";
import * as envModule from "@/server/env";

describe("Client IP Extraction Unit Tests (Section 6 & 20)", () => {
  it("ignores X-Forwarded-For when TRUST_PROXY is false", () => {
    const originalTrust = envModule.env.TRUST_PROXY;
    (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = false;

    try {
      const req = new Request("http://localhost:3000/api/auth/login", {
        headers: {
          "x-forwarded-for": "203.0.113.195, 70.41.3.18, 150.172.238.178",
        },
      });

      const ip = getClientIp(req);
      // Never blindly trust proxy headers
      expect(ip).toBe("127.0.0.1");
    } finally {
      (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = originalTrust;
    }
  });

  it("extracts the LAST entry of X-Forwarded-For when TRUST_PROXY is true", () => {
    // Temporarily mock TRUST_PROXY as true
    const originalTrust = envModule.env.TRUST_PROXY;
    (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = true;

    try {
      const req = new Request("http://localhost:3000/api/auth/login", {
        headers: {
          "x-forwarded-for": "spoofed-client-ip, 198.51.100.5, 203.0.113.50",
        },
      });

      const ip = getClientIp(req);
      // Must be the LAST entry (which the trusted reverse proxy appended), NOT the first
      expect(ip).toBe("203.0.113.50");
      expect(ip).not.toBe("spoofed-client-ip");
    } finally {
      (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = originalTrust;
    }
  });

  it("ignores malformed or overlong X-Forwarded-For values when TRUST_PROXY is true", () => {
    const originalTrust = envModule.env.TRUST_PROXY;
    (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = true;

    try {
      const req = new Request("http://localhost:3000/api/auth/login", {
        headers: {
          "x-forwarded-for": "198.51.100.5, not-an-ip-spoof-payload",
        },
      });
      expect(getClientIp(req)).toBe("127.0.0.1");
    } finally {
      (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = originalTrust;
    }
  });

  it("reads the last valid IP from x-vercel-forwarded-for when TRUST_PROXY is true", () => {
    const originalTrust = envModule.env.TRUST_PROXY;
    (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = true;

    try {
      const req = new Request("http://localhost:3000/api/auth/login", {
        headers: {
          "x-vercel-forwarded-for": "198.51.100.99, 203.0.113.77",
        },
      });
      expect(getClientIp(req)).toBe("203.0.113.77");
    } finally {
      (envModule.env as { TRUST_PROXY: boolean }).TRUST_PROXY = originalTrust;
    }
  });
});
