import { createHash, randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  isValidPkceChallenge,
  openMobileAuthCode,
  sealMobileAuthCode,
} from "@/server/auth/google";

describe("Mobile Google OAuth PKCE code sealing", () => {
  it("validates 43-char base64url PKCE challenges", () => {
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    expect(isValidPkceChallenge(challenge)).toBe(true);
    expect(isValidPkceChallenge("too-short")).toBe(false);
    expect(isValidPkceChallenge(null)).toBe(false);
  });

  it("seals and opens a valid code only with the matching verifier", () => {
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const sessionId = randomUUID();
    const token = randomBytes(32).toString("base64url");

    const code = sealMobileAuthCode({ sessionId, token, challenge });
    expect(code).not.toContain(token);
    expect(code).not.toContain(sessionId);

    const wrongVerifier = randomBytes(32).toString("base64url");
    expect(openMobileAuthCode(code, wrongVerifier)).toBeNull();
    expect(openMobileAuthCode("tampered.code.here", verifier)).toBeNull();

    const opened = openMobileAuthCode(code, verifier);
    expect(opened).not.toBeNull();
    expect(opened?.sessionId).toBe(sessionId);
    expect(opened?.token).toBe(token);
    expect(opened?.jti).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
