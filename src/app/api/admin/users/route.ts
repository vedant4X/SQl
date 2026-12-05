import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { requireAdmin } from "@/server/auth/admin";
import { lookupAdminUsers } from "@/server/admin";

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if ("errorResponse" in auth) {
    return auth.errorResponse;
  }

  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q") || "";
    const limit = Number(searchParams.get("limit") || 25);
    const users = await lookupAdminUsers(q, Number.isFinite(limit) ? limit : 25);
    return apiSuccess({ users }, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:ADMIN:USERS:${requestId}]`, err);
    return apiError("Failed to search users.", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
