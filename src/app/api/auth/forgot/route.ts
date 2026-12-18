import crypto from "node:crypto";
import { validateCsrf } from "@/server/auth/csrf";
import { passwordSignInEnabled } from "@/server/auth/methods";
import { getClientIp } from "@/server/auth/ip";
import { checkForgotRateLimit } from "@/server/auth/rate-limit";
import { forgotInputSchema, normalizeEmail, formatZodErrors } from "@/server/auth/validation";
import { requestPasswordReset, GENERIC_FORGOT_MESSAGE } from "@/server/auth/reset";
import { apiSuccess, apiError } from "@/server/api/response";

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

    const parsed = forgotInputSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("Validation failed", 400, "VALIDATION_ERROR", formatZodErrors(parsed.error));
    }

    const { email } = parsed.data;
    const emailNorm = normalizeEmail(email);

    // Rate limiting: 10/hr per IP, 3/hr per email
    const rateLimit = await checkForgotRateLimit(clientIp, emailNorm);
    if (!rateLimit.allowed) {
      const retryAfter = rateLimit.retryAfter || 60;
      return apiError(
        "Too many requests. Please try again later.",
        429,
        "RATE_LIMITED",
        undefined,
        { "Retry-After": String(retryAfter) }
      );
    }

    await requestPasswordReset(email);
    return apiSuccess({ message: GENERIC_FORGOT_MESSAGE }, 200);
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error(`[API:FORGOT:${requestId}]`, error);
    return apiError("An unexpected error occurred", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
