import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { requireAdmin } from "@/server/auth/admin";
import { getAdminOverview } from "@/server/admin";

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if ("errorResponse" in auth) {
    return auth.errorResponse;
  }

  try {
    const overview = await getAdminOverview();
    return apiSuccess(overview, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:ADMIN:OVERVIEW:${requestId}]`, err);
    return apiError("Failed to load admin overview.", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
