import crypto from "node:crypto";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import {
  GUEST_COOKIE_NAME,
  getGuestIdFromRequest,
  mergeGuestAccount,
} from "@/server/auth/guest";
import { apiSuccess, apiError } from "@/server/api/response";

export async function POST(req: Request) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return apiError("Authentication required", 401, "UNAUTHORIZED");
  }

  const guestId = getGuestIdFromRequest(req);

  try {
    const result = await mergeGuestAccount(session.user.id, guestId);

    const res = apiSuccess({ mergedCount: result.mergedCount }, 200);

    // Clear guest_id cookie after merge
    res.cookies.set(GUEST_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });

    return res;
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error(`[API:MERGE_GUEST:${requestId}]`, error);
    return apiError("An unexpected error occurred", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
