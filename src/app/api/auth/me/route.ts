import crypto from "node:crypto";
import { getSessionFromRequest } from "@/server/auth/session";
import { apiError, apiSuccess } from "@/server/api/response";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req);

    if (!session) {
      return apiSuccess({ user: null }, 200);
    }

    return apiSuccess({ user: session.user }, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:AUTH:ME:${requestId}]`, err);
    return apiError(
      "Service temporarily unavailable.",
      500,
      "INTERNAL_ERROR",
      undefined,
      undefined,
      requestId
    );
  }
}
