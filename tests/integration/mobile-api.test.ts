import { createHash, randomBytes, randomUUID } from "node:crypto";
import { LoginTicket, OAuth2Client, type TokenPayload } from "google-auth-library";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as topicsHandler } from "@/app/api/topics/route";
import { GET as datasetsHandler } from "@/app/api/datasets/route";
import { GET as dashboardHandler } from "@/app/api/dashboard/route";
import { GET as authMethodsHandler } from "@/app/api/auth/methods/route";
import { GET as mobileGoogleStart } from "@/app/api/auth/google/mobile/route";
import { GET as finishGoogle } from "@/app/api/auth/google/callback/route";
import { POST as mobileGoogleExchange } from "@/app/api/auth/google/mobile/exchange/route";
import { createSession, getSessionFromRequest, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { env } from "@/server/env";

describe("Mobile API endpoints & Google PKCE handoff", () => {
  const runId = randomUUID();
  const rateLimitIp = `2001:db8:${runId.slice(0, 4)}:${runId.slice(4, 8)}::2`;
  const testEmails = new Set<string>();
  const usedJtiKeys = new Set<string>();
  let originalConfig: Pick<
    typeof env,
    "GOOGLE_OAUTH_CLIENT_ID" | "GOOGLE_OAUTH_CLIENT_SECRET" | "GOOGLE_AUTH_MIGRATION_MODE"
  >;

  beforeAll(() => {
    originalConfig = {
      GOOGLE_OAUTH_CLIENT_ID: env.GOOGLE_OAUTH_CLIENT_ID,
      GOOGLE_OAUTH_CLIENT_SECRET: env.GOOGLE_OAUTH_CLIENT_SECRET,
      GOOGLE_AUTH_MIGRATION_MODE: env.GOOGLE_AUTH_MIGRATION_MODE,
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    Object.assign(env, originalConfig);
    const pool = getAppPool();
    for (const email of testEmails) {
      await pool.query("DELETE FROM users WHERE email_normalized = ?", [email.toLowerCase()]);
    }
    await pool.query("DELETE FROM rate_limits WHERE `key` IN (?)", [
      [
        `google:ip:${rateLimitIp}`,
        `google:mobile:exchange:${rateLimitIp}`,
        ...usedJtiKeys,
      ],
    ]);
  });

  it("GET /api/topics and GET /api/datasets return full public catalogs without leaking hidden data", async () => {
    const topicsRes = await topicsHandler();
    expect(topicsRes.status).toBe(200);
    const topicsJson = await topicsRes.json();
    expect(topicsJson.ok).toBe(true);
    expect(topicsJson.data).toHaveLength(12);

    const datasetsRes = await datasetsHandler();
    expect(datasetsRes.status).toBe(200);
    const datasetsJson = await datasetsRes.json();
    expect(datasetsJson.ok).toBe(true);
    expect(datasetsJson.data).toHaveLength(15);
    const rawDatasets = JSON.stringify(datasetsJson);
    expect(rawDatasets).not.toContain("hidden1");
    expect(rawDatasets).not.toContain("hidden2");
  });

  it("GET /api/auth/methods returns current auth capability flags", async () => {
    const res = await authMethodsHandler();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(typeof json.data.googleSignIn).toBe("boolean");
    expect(typeof json.data.passwordSignIn).toBe("boolean");
  });

  it("GET /api/dashboard rejects unauthenticated callers and returns stats for authenticated users", async () => {
    const unauthRes = await dashboardHandler(
      new Request(new URL("/api/dashboard", env.APP_BASE_URL))
    );
    expect(unauthRes.status).toBe(401);

    const userId = randomUUID();
    const email = `dash-mobile-${randomUUID()}@example.com`;
    testEmails.add(email);
    const pool = getAppPool();
    await pool.query(
      `INSERT INTO users (id, email, email_normalized, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, 'Mobile Dashboard User', 'user', 'UTC', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
      [userId, email, email.toLowerCase()]
    );
    const session = await createSession(userId, "QuroAndroidTest");

    const authRes = await dashboardHandler(
      new Request(new URL("/api/dashboard", env.APP_BASE_URL), {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${session.token}` },
      })
    );
    expect(authRes.status).toBe(200);
    const json = await authRes.json();
    expect(json.ok).toBe(true);
    expect(json.data.totalQuestions).toBe(384);
    expect(Array.isArray(json.data.recommendedQuestions)).toBe(true);
  });

  it("completes Google PKCE mobile handoff once and rejects code replay or wrong verifier", async () => {
    const clientId = "fake-mobile-client.apps.googleusercontent.com";
    env.GOOGLE_OAUTH_CLIENT_ID = clientId;
    env.GOOGLE_OAUTH_CLIENT_SECRET = "test-mobile-secret";

    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");

    const startUrl = new URL("/api/auth/google/mobile", env.APP_BASE_URL);
    startUrl.searchParams.set("challenge", challenge);
    const startRes = await mobileGoogleStart(
      new NextRequest(startUrl, { headers: { "x-forwarded-for": rateLimitIp } })
    );
    expect(startRes.status).toBe(303);

    const googleAuthUrl = new URL(startRes.headers.get("location") ?? "");
    expect(googleAuthUrl.origin).toBe("https://accounts.google.com");
    const flowCookie = (startRes.headers.get("set-cookie") ?? "").split(";")[0];

    const email = `mobile-oauth-${randomUUID()}@example.com`;
    testEmails.add(email);
    vi.spyOn(OAuth2Client.prototype, "getToken").mockImplementation(async () => ({
      tokens: { id_token: "mobile-id-token" },
    }));
    vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockImplementation(
      async () =>
        new LoginTicket(undefined, {
          sub: randomUUID(),
          email,
          email_verified: true,
          name: "Mobile OAuth User",
          iss: "https://accounts.google.com",
          aud: clientId,
          iat: 1,
          exp: 2,
          nonce: googleAuthUrl.searchParams.get("nonce") ?? undefined,
        } satisfies Partial<TokenPayload> as TokenPayload)
    );

    const callbackUrl = new URL("/api/auth/google/callback", env.APP_BASE_URL);
    callbackUrl.searchParams.set("state", googleAuthUrl.searchParams.get("state") ?? "");
    callbackUrl.searchParams.set("code", "google-code");

    const callbackRes = await finishGoogle(
      new NextRequest(callbackUrl, { headers: { cookie: flowCookie } })
    );
    expect(callbackRes.status).toBe(303);
    const redirectTarget = callbackRes.headers.get("location") ?? "";
    expect(redirectTarget.startsWith("quro://auth/callback?code=")).toBe(true);
    expect(callbackRes.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();

    const handoffCode = new URL(redirectTarget).searchParams.get("code") ?? "";

    // Wrong verifier fails
    const badVerifierRes = await mobileGoogleExchange(
      new Request(new URL("/api/auth/google/mobile/exchange", env.APP_BASE_URL), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: new URL(env.APP_BASE_URL).origin,
          "x-forwarded-for": rateLimitIp,
        },
        body: JSON.stringify({
          code: handoffCode,
          codeVerifier: randomBytes(32).toString("base64url"),
        }),
      })
    );
    expect(badVerifierRes.status).toBe(401);

    // Valid verifier succeeds once
    const goodRes = await mobileGoogleExchange(
      new Request(new URL("/api/auth/google/mobile/exchange", env.APP_BASE_URL), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: new URL(env.APP_BASE_URL).origin,
          "x-forwarded-for": rateLimitIp,
        },
        body: JSON.stringify({ code: handoffCode, codeVerifier: verifier }),
      })
    );
    expect(goodRes.status).toBe(200);
    const goodJson = await goodRes.json();
    expect(goodJson.ok).toBe(true);
    expect(goodJson.data.user.email).toBe(email);

    const sessionCookie = (goodRes.headers.get("set-cookie") ?? "").split(";")[0];
    const validated = await getSessionFromRequest(
      new Request(env.APP_BASE_URL, { headers: { cookie: sessionCookie } })
    );
    expect(validated?.user.email).toBe(email);

    // Replay is rejected
    const replayRes = await mobileGoogleExchange(
      new Request(new URL("/api/auth/google/mobile/exchange", env.APP_BASE_URL), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: new URL(env.APP_BASE_URL).origin,
          "x-forwarded-for": rateLimitIp,
        },
        body: JSON.stringify({ code: handoffCode, codeVerifier: verifier }),
      })
    );
    expect(replayRes.status).toBe(401);
  });
});
