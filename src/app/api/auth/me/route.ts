import { googleSignInEnabled } from "@/server/auth/methods";
import crypto from "node:crypto";
import { getSessionFromRequest } from "@/server/auth/session";
import { apiError, apiSuccess } from "@/server/api/response";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req);

    return apiSuccess(
      { user: session?.user ?? null, googleSignIn: googleSignInEnabled() },
      200,
      { "Cache-Control": "private, no-store" }
    );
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
