import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { getSessionFromRequest } from "@/server/auth/session";
import { getGuestIdFromRequest } from "@/server/auth/guest";
import {
  findActiveSandboxRow,
  getSandboxQuotas,
  type SandboxOwnerType,
} from "@/server/playground/provisioner";
import { measureSandboxUsage } from "@/server/playground/runner";
import { serializeSandboxState } from "@/server/playground/identity";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    const ownerType: SandboxOwnerType = session ? "user" : "guest";
    const ownerId = session ? session.userId : getGuestIdFromRequest(req);
    const quotas = getSandboxQuotas(ownerType);

    if (!ownerId) {
      return apiSuccess({ sandbox: null, quotas }, 200);
    }

    const row = await findActiveSandboxRow(ownerType, ownerId);
    if (!row || !row.db_user) {
      return apiSuccess({ sandbox: null, quotas }, 200);
    }

    const usage = await measureSandboxUsage(row.schema_name);
    return apiSuccess(
      {
        sandbox: serializeSandboxState({ id: row.id, ownerType }, usage),
        quotas,
      },
      200
    );
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:PLAYGROUND:GET:${requestId}]`, err);
    return apiError("Failed to load playground status.", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
