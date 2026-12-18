import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { getSessionFromRequest } from "@/server/auth/session";
import { getUserDashboardData } from "@/server/dashboard/stats";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return apiError("Authentication required", 401, "UNAUTHORIZED");
  }

  try {
    const data = await getUserDashboardData(session.userId, session.user.timezone);
    return apiSuccess(data, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:DASHBOARD:GET:${requestId}]`, err);
    return apiError(
      "Unable to load dashboard right now.",
      500,
      "INTERNAL_ERROR",
      undefined,
      undefined,
      requestId
    );
  }
}
