import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import {
  isAuthorizedCronRequest,
  parseCleanupQueryParams,
} from "@/server/cleanup";
import { cleanupExpiredSandboxes } from "@/server/playground/provisioner";

/**
 * Sandbox-only cleanup route (GET per Vercel Cron).
 * Requires Authorization: Bearer <CRON_SECRET>.
 */
export async function GET(req: Request) {
  if (!isAuthorizedCronRequest(req)) {
    return apiError("Unauthorized cron request.", 401, "UNAUTHORIZED");
  }

  try {
    const options = parseCleanupQueryParams(req.url);
    const summary = await cleanupExpiredSandboxes(options);
    return apiSuccess(summary, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:CRON:CLEANUP_SANDBOXES:${requestId}]`, err);
    return apiError(
      "Cleanup failed.",
      500,
      "INTERNAL_ERROR",
      undefined,
      undefined,
      requestId
    );
  }
}
