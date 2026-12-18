import crypto from "node:crypto";
import { validateCsrf } from "@/server/auth/csrf";
import { passwordSignInEnabled } from "@/server/auth/methods";
import { getClientIp } from "@/server/auth/ip";
import { checkResetRateLimit } from "@/server/auth/rate-limit";
import { resetInputSchema, formatZodErrors } from "@/server/auth/validation";
import { resetPasswordWithCode } from "@/server/auth/reset";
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
    const rateLimit = await checkResetRateLimit(clientIp);
    if (!rateLimit.allowed) {
      const retryAfter = rateLimit.retryAfter || 60;
      return apiError(
        "Too many reset attempts. Please try again later.",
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

    const parsed = resetInputSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("Validation failed", 400, "VALIDATION_ERROR", formatZodErrors(parsed.error));
    }

    const { email, code, newPassword } = parsed.data;

    const result = await resetPasswordWithCode(email, code, newPassword);
    if (!result.success) {
      return apiError(result.error || "Invalid or expired reset code", 400, "INVALID_CODE");
    }

    return apiSuccess({}, 200);
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error(`[API:RESET:${requestId}]`, error);
    return apiError("An unexpected error occurred", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
