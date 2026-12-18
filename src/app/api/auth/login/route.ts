import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import { validateCsrf } from "@/server/auth/csrf";
import { passwordSignInEnabled } from "@/server/auth/methods";
import { getClientIp } from "@/server/auth/ip";
import { checkLoginRateLimit } from "@/server/auth/rate-limit";
import {
  loginInputSchema,
  normalizeEmail,
  normalizeUsername,
} from "@/server/auth/validation";
import { verifyPassword, dummyPasswordCheck } from "@/server/auth/passwords";
import { createSession, getSessionCookieOptions } from "@/server/auth/session";
import { apiSuccess, apiError } from "@/server/api/response";

const GENERIC_LOGIN_ERROR = "Invalid email/username or password";

export async function POST(req: Request) {
  try {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
    }
    if (!passwordSignInEnabled()) {
      return apiError("Continue with Google to sign in.", 410, "PASSWORD_AUTH_DISABLED");
    }

    const clientIp = getClientIp(req);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return apiError("Invalid JSON body", 400, "INVALID_JSON");
    }

    const parsed = loginInputSchema.safeParse(body);
    if (!parsed.success) {
      // Section 6A: A validation failure on login returns the same generic error as a wrong password
      return apiError(GENERIC_LOGIN_ERROR, 401, "INVALID_CREDENTIALS");
    }

    const { identifier, password } = parsed.data;

    // Rate limiting per IP and NFKC-normalized identifier
    const rateLimit = await checkLoginRateLimit(
      clientIp,
      identifier.normalize("NFKC").trim().toLowerCase()
    );
  if (!rateLimit.allowed) {
    const retryAfter = rateLimit.retryAfter || 60;
    return apiError(
      "Too many login attempts. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(retryAfter) }
    );
  }

  const isEmail = identifier.includes("@");
  const normalizedId = isEmail ? normalizeEmail(identifier) : normalizeUsername(identifier);

  const pool = getAppPool();

    const query = isEmail
      ? "SELECT id, email, username, display_name, role, timezone, password_hash, created_at FROM users WHERE email_normalized = ? LIMIT 1"
      : "SELECT id, email, username, display_name, role, timezone, password_hash, created_at FROM users WHERE username_normalized = ? LIMIT 1";

    const [users] = await pool.query<RowDataPacket[]>(query, [normalizedId]);

    const user = users[0];
    if (!user?.password_hash) {
      // Match password verification timing for accounts without a password.
      await dummyPasswordCheck(password);
      return apiError(GENERIC_LOGIN_ERROR, 401, "INVALID_CREDENTIALS");
    }

    const passwordValid = await verifyPassword(password, user.password_hash);

    if (!passwordValid) {
      return apiError(GENERIC_LOGIN_ERROR, 401, "INVALID_CREDENTIALS");
    }

    // Update last_login_at
    await pool.query(
      "UPDATE users SET last_login_at = UTC_TIMESTAMP(3) WHERE id = ?",
      [user.id]
    );

    const userAgent = req.headers.get("user-agent") || "unknown";
    const session = await createSession(user.id, userAgent);

    const userResponse = {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      timezone: user.timezone,
      createdAt: new Date(user.created_at).toISOString(),
    };

    const res = apiSuccess({ user: userResponse }, 200);
    const cookieOpts = getSessionCookieOptions(session.expiresAt);
    res.cookies.set(cookieOpts.name, session.token, cookieOpts);

    return res;
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error(`[API:LOGIN:${requestId}]`, error);
    return apiError("An unexpected error occurred", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
