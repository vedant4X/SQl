import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { validateCsrf } from "@/server/auth/csrf";
import { googleSignInEnabled } from "@/server/auth/methods";
import { getClientIp } from "@/server/auth/ip";
import { checkRegisterRateLimit } from "@/server/auth/rate-limit";
import {
  registerInputSchema,
  normalizeEmail,
  normalizeUsername,
  cleanDisplayName,
  formatZodErrors,
} from "@/server/auth/validation";
import { hashPassword } from "@/server/auth/passwords";
import { createSession, getSessionCookieOptions } from "@/server/auth/session";
import { apiSuccess, apiError } from "@/server/api/response";

export async function POST(req: Request) {
  try {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
    }
    if (googleSignInEnabled()) {
      return apiError("Continue with Google to create an account.", 410, "PASSWORD_AUTH_DISABLED");
    }

    const clientIp = getClientIp(req);
    const rateLimit = await checkRegisterRateLimit(clientIp);
    if (!rateLimit.allowed) {
      const retryAfter = rateLimit.retryAfter || 60;
      return apiError(
        "Too many registration attempts. Please try again later.",
        429,
        "RATE_LIMITED",
        undefined,
        { "Retry-After": String(retryAfter) }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return apiError("Invalid JSON body", 400, "INVALID_JSON");
    }

    const parsed = registerInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Validation failed", 400, "VALIDATION_ERROR", formatZodErrors(parsed.error));
  }

  const { email, password, displayName, username } = parsed.data;
  const emailNorm = normalizeEmail(email);
  const usernameNorm = username ? normalizeUsername(username) : null;
  const cleanedDisplayName = cleanDisplayName(displayName);

  const pool = getAppPool();

    // Check duplicate email (Section 6: return 409 "An account with this email already exists.")
    const [existingEmail] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE email_normalized = ? LIMIT 1",
      [emailNorm]
    );

    if (existingEmail.length > 0) {
      return apiError("An account with this email already exists.", 409, "EMAIL_EXISTS");
    }

    // Check duplicate username if provided
    if (usernameNorm) {
      const [existingUsername] = await pool.query<RowDataPacket[]>(
        "SELECT id FROM users WHERE username_normalized = ? LIMIT 1",
        [usernameNorm]
      );
      if (existingUsername.length > 0) {
        return apiError("Username is already taken.", 409, "USERNAME_EXISTS");
      }
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    const now = new Date();
    const formattedNow = formatUtcDateTime(now);

    // Insert user
    await pool.query(
      `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'user', 'UTC', ?, ?, ?)`,
      [
        userId,
        email.trim(),
        emailNorm,
        username ? username.trim() : null,
        usernameNorm,
        passwordHash,
        cleanedDisplayName,
        formattedNow,
        formattedNow,
        formattedNow,
      ]
    );

    // Insert default user settings
    await pool.query(
      `INSERT INTO user_settings (user_id, practice_mode, theme, updated_at)
       VALUES (?, 0, 'dark', ?)`,
      [userId, formattedNow]
    );

    const userAgent = req.headers.get("user-agent") || "unknown";
    const session = await createSession(userId, userAgent);

    const userResponse = {
      id: userId,
      email: email.trim(),
      username: username ? username.trim() : null,
      displayName: cleanedDisplayName,
      role: "user" as const,
      timezone: "UTC",
      createdAt: now.toISOString(),
    };

    const res = apiSuccess({ user: userResponse }, 201);
    const cookieOpts = getSessionCookieOptions(session.expiresAt);
    res.cookies.set(cookieOpts.name, session.token, cookieOpts);

    return res;
  } catch (error: unknown) {
    const err = error as { errno?: number; code?: string; message?: string };
    if (err.errno === 1062) {
      return apiError("An account with this email or username already exists.", 409, "CONFLICT");
    }
    const requestId = crypto.randomUUID();
    console.error(`[API:REGISTER:${requestId}]`, error);
    return apiError("An unexpected error occurred", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
