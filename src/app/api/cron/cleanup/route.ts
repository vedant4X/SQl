import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import {
  isAuthorizedCronRequest,
  parseCleanupQueryParams,
  runAllCleanups,
} from "@/server/cleanup";

/**
 * Vercel Cron cleanup endpoint.
 * Accepts HTTP GET only per Vercel Cron invocation semantics and requires
 * Authorization: Bearer <CRON_SECRET> validated in constant time.
 */
export async function GET(req: Request) {
  if (!isAuthorizedCronRequest(req)) {
    return apiError("Unauthorized cron request.", 401, "UNAUTHORIZED");
  }

  try {
    const options = parseCleanupQueryParams(req.url);
    const summary = await runAllCleanups(options);
    return apiSuccess(summary, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:CRON:CLEANUP:${requestId}]`, err);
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
