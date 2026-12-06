import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { validateCsrf } from "@/server/auth/csrf";
import { getClientIp } from "@/server/auth/ip";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { findActiveSandboxRow, resetSandbox } from "@/server/playground/provisioner";
import {
  attachMintedGuestCookie,
  resolvePlaygroundIdentity,
  serializeSandboxState,
} from "@/server/playground/identity";
import { measureSandboxUsage } from "@/server/playground/runner";

export async function POST(req: Request) {
  try {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
    }

    const identity = await resolvePlaygroundIdentity(req, true);
    if (!identity) {
      return apiError("Could not resolve sandbox identity.", 400, "IDENTITY_ERROR");
    }

    const ip = getClientIp(req);
    const rate = await checkRateLimit(
      `playground:reset:${identity.ownerType}:${identity.ownerId}`,
      6,
      600
    );
    if (!rate.allowed) {
      return apiError(
        "Reset rate limit exceeded. Please wait before resetting again.",
        429,
        "RATE_LIMITED",
        undefined,
        rate.retryAfter ? { "Retry-After": String(rate.retryAfter) } : undefined
      );
    }

    const existing = await findActiveSandboxRow(identity.ownerType, identity.ownerId);
    if (!existing || !existing.db_user) {
      const provKey =
        identity.ownerType === "guest"
          ? `playground:provision:ip:${ip}`
          : `playground:provision:user:${identity.ownerId}`;
      const provMax = identity.ownerType === "guest" ? 3 : 5;
      const provRate = await checkRateLimit(provKey, provMax, 3600);
      if (!provRate.allowed) {
        return apiError(
          "Too many sandbox provisioning attempts. Please try again later.",
          429,
          "RATE_LIMITED",
          undefined,
          provRate.retryAfter ? { "Retry-After": String(provRate.retryAfter) } : undefined
        );
      }
    }

    const sandbox = await resetSandbox(identity.ownerType, identity.ownerId);
    const usage = await measureSandboxUsage(sandbox.schemaName);

    const res = apiSuccess(
      {
        sandbox: serializeSandboxState(sandbox, usage),
      },
      200
    );
    return attachMintedGuestCookie(res, identity.mintedGuestId);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:PLAYGROUND:RESET:${requestId}]`, err);
    return apiError(
      "Failed to reset sandbox.",
      500,
      "INTERNAL_ERROR",
      undefined,
      undefined,
      requestId
    );
  }
}
