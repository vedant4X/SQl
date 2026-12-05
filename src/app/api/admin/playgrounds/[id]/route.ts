import crypto from "node:crypto";
import { z } from "zod";
import { apiError, apiSuccess } from "@/server/api/response";
import { validateCsrf } from "@/server/auth/csrf";
import { requireAdmin } from "@/server/auth/admin";
import { deleteAdminPlayground } from "@/server/admin";

const deleteConfirmSchema = z.object({
  confirmSchema: z.string().trim().min(1, "Confirmation schema name is required").max(64),
});

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
  }

  const auth = await requireAdmin(req);
  if ("errorResponse" in auth) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return apiError("Invalid playground identifier.", 400, "VALIDATION_ERROR");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON request body.", 400, "INVALID_JSON");
  }

  const parsed = deleteConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message || "Confirmation schema name is required.",
      400,
      "CONFIRMATION_REQUIRED",
      { confirmSchema: "Type the exact schema name to confirm deletion." }
    );
  }

  try {
    const result = await deleteAdminPlayground({
      id,
      confirmSchema: parsed.data.confirmSchema,
      adminUserId: auth.session.userId,
    });

    if (!result.ok) {
      const status =
        result.code === "NOT_FOUND"
          ? 404
          : result.code === "CONFIRMATION_MISMATCH"
            ? 400
            : 409;
      return apiError(result.message, status, result.code);
    }

    return apiSuccess(
      {
        deletedId: result.deletedId,
        schemaName: result.schemaName,
        dbUser: result.dbUser,
        auditId: result.auditId,
      },
      200
    );
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error("[API:ADMIN:PLAYGROUNDS:REMOVE:" + requestId + "]", err);
    return apiError(
      "Failed to delete playground.",
      500,
      "INTERNAL_ERROR",
      undefined,
      undefined,
      requestId
    );
  }
}
