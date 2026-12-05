import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { validateCsrf } from "@/server/auth/csrf";
import { getClientIp } from "@/server/auth/ip";
import { checkRateLimit } from "@/server/auth/rate-limit";
import {
  findActiveSandboxRow,
  getOrCreateSandbox,
} from "@/server/playground/provisioner";
import {
  attachMintedGuestCookie,
  resolvePlaygroundIdentity,
  serializeSandboxState,
} from "@/server/playground/identity";
import { measureSandboxUsage } from "@/server/playground/runner";

export async function POST(req: Request) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
  }

  const identity = await resolvePlaygroundIdentity(req, true);
  if (!identity) {
    return apiError("Could not resolve sandbox identity.", 400, "IDENTITY_ERROR");
  }

  try {
    const existing = await findActiveSandboxRow(identity.ownerType, identity.ownerId);
    if (!existing || !existing.db_user) {
      const ip = getClientIp(req);
      const limitKey =
        identity.ownerType === "guest"
          ? `playground:provision:ip:${ip}`
          : `playground:provision:user:${identity.ownerId}`;
      const limitMax = identity.ownerType === "guest" ? 3 : 5;
      const rate = await checkRateLimit(limitKey, limitMax, 3600);
      if (!rate.allowed) {
        return apiError(
          "Too many sandbox provisioning attempts. Please try again later.",
          429,
          "RATE_LIMITED",
          undefined,
          rate.retryAfter ? { "Retry-After": String(rate.retryAfter) } : undefined
        );
      }
    }

    const sandbox = await getOrCreateSandbox(identity.ownerType, identity.ownerId);
    const usage = await measureSandboxUsage(sandbox.schemaName);

    const res = apiSuccess(
      {
        sandbox: serializeSandboxState(sandbox, usage),
        createdNewly: sandbox.createdNewly,
      },
      sandbox.createdNewly ? 201 : 200
    );
    return attachMintedGuestCookie(res, identity.mintedGuestId);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:PLAYGROUND:PROVISION:${requestId}]`, err);
    return apiError("Failed to provision sandbox.", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
