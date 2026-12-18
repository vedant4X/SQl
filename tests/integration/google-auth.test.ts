import { createHash, randomUUID } from "node:crypto";
import { LoginTicket, OAuth2Client, type TokenPayload } from "google-auth-library";
import type { RowDataPacket } from "mysql2";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { POST as startGoogle } from "@/app/api/auth/google/route";
import { GET as finishGoogle } from "@/app/api/auth/google/callback/route";
import { POST as passwordLogin } from "@/app/api/auth/login/route";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as forgot } from "@/app/api/auth/forgot/route";
import { POST as reset } from "@/app/api/auth/reset/route";
import { googleCompletionCookie } from "@/server/auth/google";
import { createSession, getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { env } from "@/server/env";

const runId = randomUUID();
const clientId = "fake-google-client.apps.googleusercontent.com";
const rateLimitIp = `2001:db8:${runId.slice(0, 4)}:${runId.slice(4, 8)}::1`;
const emails = new Set<string>();
let originalConfig: Pick<typeof env, "GOOGLE_OAUTH_CLIENT_ID" | "GOOGLE_OAUTH_CLIENT_SECRET" | "GOOGLE_AUTH_MIGRATION_MODE">;

beforeAll(() => {
  originalConfig = {
    GOOGLE_OAUTH_CLIENT_ID: env.GOOGLE_OAUTH_CLIENT_ID,
    GOOGLE_OAUTH_CLIENT_SECRET: env.GOOGLE_OAUTH_CLIENT_SECRET,
    GOOGLE_AUTH_MIGRATION_MODE: env.GOOGLE_AUTH_MIGRATION_MODE,
  };
  env.GOOGLE_OAUTH_CLIENT_ID = clientId;
  env.GOOGLE_OAUTH_CLIENT_SECRET = "test-client-secret";
  env.GOOGLE_AUTH_MIGRATION_MODE = "false";
});

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  Object.assign(env, originalConfig);
  const pool = getAppPool();
  for (const email of emails) await pool.query("DELETE FROM users WHERE email_normalized = ?", [email]);
  await pool.query("DELETE FROM rate_limits WHERE `key` = ?", [`google:ip:${rateLimitIp}`]);
  await pool.end();
});

function uniqueEmail() {
  const email = `oauth-${randomUUID()}@example.com`;
  emails.add(email);
  return email;
}

function post(path: string, body: object, cookie = "", origin = new URL(env.APP_BASE_URL).origin) {
  return new Request(new URL(`/api/auth/${path}`, env.APP_BASE_URL), {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-forwarded-for": rateLimitIp, cookie },
    body: JSON.stringify(body),
  });
}

async function start(action: "sign-in" | "link" = "sign-in", session = "") {
  const response = await startGoogle(post("google", { action }, session));
  expect(response.status).toBe(200);
  const { data } = await response.json();
  const url = new URL(data.authorizationUrl);
  expect(url.origin).toBe("https://accounts.google.com");
  expect(url.searchParams.get("client_id")).toBe(clientId);
  expect(url.searchParams.get("redirect_uri")).toBe(new URL("/api/auth/google/callback", env.APP_BASE_URL).href);
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  const setCookie = response.headers.get("set-cookie") ?? "";
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toContain("SameSite=lax");
  return { url, cookie: setCookie.split(";")[0] };
}

function finish(flow: Awaited<ReturnType<typeof start>>, session = "") {
  const callbackUrl = new URL("/api/auth/google/callback", env.APP_BASE_URL);
  callbackUrl.searchParams.set("state", flow.url.searchParams.get("state") ?? "");
  callbackUrl.searchParams.set("code", "test-code");
  const cookie = [flow.cookie, session].filter(Boolean).join("; ");
  return finishGoogle(new NextRequest(callbackUrl, { headers: { cookie } }));
}

function mockGoogle(flow: Awaited<ReturnType<typeof start>>, claims: Partial<TokenPayload>) {
  const exchange = vi.spyOn(OAuth2Client.prototype, "getToken").mockImplementation(async () => ({
    tokens: { id_token: "test-id-token" },
  }));
  const verify = vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockImplementation(async () => new LoginTicket(undefined, {
    sub: randomUUID(), email: uniqueEmail(), email_verified: true, name: "Google Test User",
    iss: "https://accounts.google.com", aud: clientId, iat: 1, exp: 2,
    nonce: flow.url.searchParams.get("nonce") ?? undefined,
    ...claims,
  }));
  return { exchange, verify };
}

it("creates a passwordless user, issues a Nuro session, and signs in by the Google subject on return", async () => {
  const email = uniqueEmail();
  const subject = randomUUID();
  const flow = await start();
  const { exchange, verify } = mockGoogle(flow, { email, sub: subject });
  const response = await finish(flow);
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(new URL("/login/google/complete", env.APP_BASE_URL).href);
  const sessionCookie = response.cookies.get("quro_session");
  expect(sessionCookie?.httpOnly).toBe(true);
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  const verifier = exchange.mock.calls[0][0] as { codeVerifier: string };
  expect(createHash("sha256").update(verifier.codeVerifier).digest("base64url")).toBe(flow.url.searchParams.get("code_challenge"));
  expect(verify).toHaveBeenCalledWith({ idToken: "test-id-token", audience: clientId });

  const session = await getSessionFromRequest(new Request(env.APP_BASE_URL, {
    headers: { cookie: `quro_session=${sessionCookie?.value}` },
  }));
  expect(session?.user).toMatchObject({ email, role: "user", displayName: "Google Test User" });
  expect(response.cookies.get(googleCompletionCookie().name)?.value).toBe(session?.id);
  const [rows] = await getAppPool().query<RowDataPacket[]>(
    "SELECT u.password_hash, us.theme FROM users u JOIN user_settings us ON us.user_id = u.id WHERE u.id = ?",
    [session?.userId]
  );
  expect(rows).toEqual([{ password_hash: null, theme: "dark" }]);

  const nextFlow = await start();
  mockGoogle(nextFlow, { email: uniqueEmail(), sub: subject });
  const nextResponse = await finish(nextFlow);
  const nextSession = await getSessionFromRequest(new Request(env.APP_BASE_URL, {
    headers: { cookie: `quro_session=${nextResponse.cookies.get("quro_session")?.value}` },
  }));
  expect(nextSession?.userId).toBe(session?.userId);
  expect(nextSession?.id).not.toBe(session?.id);
});

it("rejects tampered state, a missing cookie, and unverified or wrong-nonce identities", async () => {
  const flow = await start();
  const { exchange } = mockGoogle(flow, {});
  const wrongState = new URL(flow.url);
  wrongState.searchParams.set("state", "incorrect");
  for (const invalid of [{ ...flow, url: wrongState }, { ...flow, cookie: "" }, { ...flow, cookie: `${flow.cookie}x` }]) {
    const response = await finish(invalid);
    expect(response.headers.get("location")).toContain("/login?google=failed");
    expect(response.cookies.has("quro_session")).toBe(false);
  }
  expect(exchange).not.toHaveBeenCalled();

  for (const claims of [{ email_verified: false }, { nonce: "other" }]) {
    const next = await start();
    mockGoogle(next, claims);
    const response = await finish(next);
    expect(response.headers.get("location")).toContain("/login?google=failed");
    expect(response.cookies.has("quro_session")).toBe(false);
  }
});

it("requires the original Nuro session to link and preserves a legacy user's identity and role", async () => {
  const email = uniqueEmail();
  const id = randomUUID();
  const subject = randomUUID();
  await getAppPool().query(
    `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, created_at, updated_at)
     VALUES (?, ?, ?, 'legacy-password-hash', 'Existing User', 'admin', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
    [id, email, email]
  );

  const signIn = await start();
  mockGoogle(signIn, { email, sub: subject });
  const collision = await finish(signIn);
  expect(collision.headers.get("location")).toContain("/login?google=link-required");
  expect(collision.cookies.has("quro_session")).toBe(false);

  expect((await startGoogle(post("google", { action: "link" }))).status).toBe(401);
  const session = await createSession(id);
  const sessionCookie = `quro_session=${session.token}`;
  const link = await start("link", sessionCookie);
  mockGoogle(link, { email, sub: subject });
  const otherSession = await createSession(id);
  expect((await finish(link, `quro_session=${otherSession.token}`)).headers.get("location")).toContain("/settings?google=link-failed");

  const retryLink = await start("link", sessionCookie);
  mockGoogle(retryLink, { email, sub: subject });
  expect((await finish(retryLink, sessionCookie)).headers.get("location")).toBe(new URL("/settings?google=linked", env.APP_BASE_URL).href);
  const [rows] = await getAppPool().query<RowDataPacket[]>(
    "SELECT role, google_subject, password_hash FROM users WHERE id = ?", [id]
  );
  expect(rows).toEqual([{ role: "admin", google_subject: subject, password_hash: null }]);
});

it("enforces the origin on OAuth start and blocks all legacy password endpoints after cutover", async () => {
  expect((await startGoogle(post("google", { action: "sign-in" }, "", "https://untrusted.example"))).status).toBe(403);
  for (const [path, route] of [["login", passwordLogin], ["register", register], ["forgot", forgot], ["reset", reset]] as const) {
    const response = await route(post(path, {}));
    expect(response.status).toBe(410);
    expect(await response.json()).toMatchObject({ error: { code: "PASSWORD_AUTH_DISABLED" } });
    expect((await route(post(path, {}, "", "https://untrusted.example"))).status).toBe(403);
  }
});

it("allows existing password users to sign in during migration while sending new users to Google", async () => {
  env.GOOGLE_AUTH_MIGRATION_MODE = "true";
  try {
    expect((await passwordLogin(post("login", {}))).status).toBe(401);
    expect((await register(post("register", {}))).status).toBe(410);
  } finally {
    env.GOOGLE_AUTH_MIGRATION_MODE = "false";
  }
});
