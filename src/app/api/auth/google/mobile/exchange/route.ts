import { z } from "zod";
import { apiError, apiSuccess } from "@/server/api/response";
import { validateCsrf } from "@/server/auth/csrf";
import { openMobileAuthCode } from "@/server/auth/google";
import { getClientIp } from "@/server/auth/ip";
import { googleSignInEnabled } from "@/server/auth/methods";
import { checkRateLimit } from "@/server/auth/rate-limit";
import {
  getSessionCookieOptions,
  SESSION_MAX_AGE_SECONDS,
  validateSession,
} from "@/server/auth/session";

const exchangeSchema = z.object({
  code: z.string().min(10).max(2048),
  codeVerifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export async function POST(req: Request) {
  const noStore = { "Cache-Control": "no-store" };

  if (!googleSignInEnabled()) {
    return apiError("Google sign-in is unavailable.", 503, "GOOGLE_AUTH_UNAVAILABLE", undefined, noStore);
  }

  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR", undefined, noStore);
  }

  const ipRate = await checkRateLimit(`google:mobile:exchange:${getClientIp(req)}`, 20, 15 * 60);
  if (!ipRate.allowed) {
    return apiError("Too many sign-in attempts. Please try again later.", 429, "RATE_LIMITED", undefined, {
      ...noStore,
      "Retry-After": String(ipRate.retryAfter ?? 60),
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON request body.", 400, "INVALID_JSON", undefined, noStore);
  }

  const parsed = exchangeSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid mobile exchange request.", 400, "VALIDATION_ERROR", undefined, noStore);
  }

  const opened = openMobileAuthCode(parsed.data.code, parsed.data.codeVerifier);
  if (!opened) {
    return apiError("Invalid or expired sign-in code.", 401, "INVALID_CODE", undefined, noStore);
  }

  // Enforce atomic single-use across serverless instances via rate_limits
  const singleUse = await checkRateLimit(`google:mobile:jti:${opened.jti}`, 1, 120);
  if (!singleUse.allowed) {
    return apiError("Sign-in code has already been used.", 401, "CODE_REUSED", undefined, noStore);
  }

  const session = await validateSession(opened.token);
  if (!session || session.id !== opened.sessionId) {
    return apiError("Session is no longer valid.", 401, "INVALID_SESSION", undefined, noStore);
  }

  const res = apiSuccess({ user: session.user }, 200, noStore);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  const cookieOpts = getSessionCookieOptions(expiresAt);
  res.cookies.set(cookieOpts.name, opened.token, cookieOpts);
  return res;
}
