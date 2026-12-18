import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { env } from "@/server/env";
import { cleanDisplayName, forgotInputSchema, normalizeEmail } from "./validation";

const CALLBACK_PATH = "/api/auth/google/callback";
const FLOW_MAX_AGE = 10 * 60;
const MOBILE_AUTH_TAG_BYTES = 16;
const randomToken = () => randomBytes(32).toString("base64url");
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const flowSchema = z.object({
  state: tokenSchema,
  nonce: tokenSchema,
  verifier: tokenSchema,
  expiresAt: z.number().int(),
  linkSessionId: z.string().uuid().nullable(),
  mobileChallenge: tokenSchema.nullable().optional(),
});

const mobileCodeSchema = z.object({
  jti: tokenSchema,
  sessionId: z.string().uuid(),
  token: z.string().min(16).max(256),
  challenge: tokenSchema,
  exp: z.number().int(),
});

export interface GoogleIdentity {
  subject: string;
  email: string;
  emailNormalized: string;
  displayName: string;
}

let client: OAuth2Client | undefined;

function getGoogleClient(): OAuth2Client {
  client ??= new OAuth2Client({
    clientId: env.GOOGLE_OAUTH_CLIENT_ID,
    clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET,
    redirectUri: new URL(CALLBACK_PATH, env.APP_BASE_URL).href,
  });
  return client;
}

export function googleFlowCookie(maxAge = FLOW_MAX_AGE) {
  const secure = new URL(env.APP_BASE_URL).protocol === "https:";
  return {
    name: secure ? "__Host-quro_google" : "quro_google",
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge,
  };
}

export function googleCompletionCookie() {
  const cookie = googleFlowCookie(60);
  return { ...cookie, name: `${cookie.name}_complete` };
}

function signFlow(encoded: string): string {
  return createHmac("sha256", env.SESSION_SECRET)
    .update(`google-oauth:${encoded}`)
    .digest("base64url");
}

export function beginGoogleFlow(linkSessionId: string | null, mobileChallenge: string | null = null) {
  const flow = {
    state: randomToken(),
    nonce: randomToken(),
    verifier: randomToken(),
    expiresAt: Date.now() + FLOW_MAX_AGE * 1000,
    linkSessionId,
    ...(mobileChallenge ? { mobileChallenge } : {}),
  };
  const encoded = Buffer.from(JSON.stringify(flow)).toString("base64url");
  const authorizationUrl = getGoogleClient().generateAuthUrl({
    scope: ["openid", "email", "profile"],
    state: flow.state,
    nonce: flow.nonce,
    prompt: "select_account",
    code_challenge_method: CodeChallengeMethod.S256,
    code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
  });
  return { authorizationUrl, cookieValue: `${encoded}.${signFlow(encoded)}` };
}

export function readGoogleFlow(cookie: string | undefined, state: string | null) {
  if (!cookie || cookie.length > 1024 || !state) return null;
  const [encoded, signature, extra] = cookie.split(".");
  if (!encoded || !tokenSchema.safeParse(signature).success || extra !== undefined) return null;

  const expected = signFlow(encoded);
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;

  try {
    const flow = flowSchema.safeParse(JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")));
    if (flow.success && flow.data.state === state && flow.data.expiresAt > Date.now()) {
      return flow.data;
    }
  } catch {
    // Invalid cookies require a fresh sign-in attempt.
  }
  return null;
}

export async function getGoogleIdentity(
  code: string,
  flow: Pick<z.infer<typeof flowSchema>, "nonce" | "verifier">
): Promise<GoogleIdentity | null> {
  const oauth = getGoogleClient();
  const { tokens } = await oauth.getToken({ code, codeVerifier: flow.verifier });
  if (!tokens.id_token) return null;

  const ticket = await oauth.verifyIdToken({
    idToken: tokens.id_token,
    audience: env.GOOGLE_OAUTH_CLIENT_ID,
  });
  const claims = ticket.getPayload();
  const emailClaim = forgotInputSchema.shape.email.safeParse(claims?.email);
  if (!claims || claims.nonce !== flow.nonce || claims.email_verified !== true ||
      typeof claims.sub !== "string" || !/^[\x21-\x7e]{1,255}$/.test(claims.sub) || !emailClaim.success) {
    return null;
  }

  const email = emailClaim.data.trim();
  const emailNormalized = normalizeEmail(email);
  if (emailNormalized.length > 254) return null;

  let displayName = "Google user";
  if (typeof claims.name === "string") {
    try {
      displayName = cleanDisplayName(claims.name);
    } catch {
      // A missing or unsupported profile name can be entered later in Settings.
    }
  }
  return { subject: claims.sub, email, emailNormalized, displayName };
}


function mobileSealKey(): Buffer {
  return createHash("sha256")
    .update(`quro-mobile-oauth:${env.SESSION_SECRET}`)
    .digest();
}

export function isValidPkceChallenge(challenge: string | null | undefined): challenge is string {
  return typeof challenge === "string" && tokenSchema.safeParse(challenge).success;
}

export function sealMobileAuthCode(input: {
  sessionId: string;
  token: string;
  challenge: string;
}): string {
  const iv = randomBytes(12);
  const payload = JSON.stringify({
    jti: randomToken(),
    sessionId: input.sessionId,
    token: input.token,
    challenge: input.challenge,
    exp: Date.now() + 60 * 1000,
  });
  const cipher = createCipheriv("aes-256-gcm", mobileSealKey(), iv, {
    authTagLength: MOBILE_AUTH_TAG_BYTES,
  });
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${encrypted.toString("base64url")}.${tag.toString("base64url")}`;
}

export function openMobileAuthCode(
  code: string,
  codeVerifier: string
): { jti: string; sessionId: string; token: string } | null {
  if (!code || code.length > 2048 || !tokenSchema.safeParse(codeVerifier).success) {
    return null;
  }
  const parts = code.split(".");
  if (parts.length !== 3) return null;

  try {
    const iv = Buffer.from(parts[0], "base64url");
    const encrypted = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    if (iv.length !== 12 || tag.length !== MOBILE_AUTH_TAG_BYTES) return null;

    const decipher = createDecipheriv("aes-256-gcm", mobileSealKey(), iv, {
      authTagLength: MOBILE_AUTH_TAG_BYTES,
    });
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");

    const parsed = mobileCodeSchema.safeParse(JSON.parse(decrypted));
    if (!parsed.success || parsed.data.exp <= Date.now()) {
      return null;
    }

    const expectedChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
    const a = Buffer.from(expectedChallenge, "utf8");
    const b = Buffer.from(parsed.data.challenge, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }

    return {
      jti: parsed.data.jti,
      sessionId: parsed.data.sessionId,
      token: parsed.data.token,
    };
  } catch {
    return null;
  }
}
