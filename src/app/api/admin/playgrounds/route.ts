import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { requireAdmin } from "@/server/auth/admin";
import { lookupAdminPlaygrounds } from "@/server/admin";

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if ("errorResponse" in auth) {
    return auth.errorResponse;
  }

  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q") || "";
    const ownerType = searchParams.get("ownerType") || "";
    const limit = Number(searchParams.get("limit") || 25);
    const playgrounds = await lookupAdminPlaygrounds(
      q,
      ownerType,
      Number.isFinite(limit) ? limit : 25
    );
    return apiSuccess({ playgrounds }, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:ADMIN:PLAYGROUNDS:${requestId}]`, err);
    return apiError("Failed to load playgrounds.", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
