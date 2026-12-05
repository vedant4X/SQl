import crypto from "node:crypto";
import { z } from "zod";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import {
  GUEST_COOKIE_NAME,
  getGuestIdFromRequest,
  mergeGuestAccount,
  mergeLocalDrafts,
} from "@/server/auth/guest";
import { MAX_DRAFT_LENGTH } from "@/lib/drafts";
import { apiSuccess, apiError } from "@/server/api/response";
import { env } from "@/server/env";

const mergeBodySchema = z.object({
  drafts: z
    .array(
      z.object({
        key: z.string().min(1).max(191),
        draftText: z.string().max(MAX_DRAFT_LENGTH),
        updatedAt: z.string().nullable().optional(),
      })
    )
    .max(200)
    .optional(),
});

export async function POST(req: Request) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return apiError("Authentication required", 401, "UNAUTHORIZED");
  }

  let drafts: z.infer<typeof mergeBodySchema>["drafts"] = [];
  const rawBody = await req.text().catch(() => "");
  if (rawBody.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return apiError("Invalid JSON request body", 400, "INVALID_JSON");
    }
    const parsed = mergeBodySchema.safeParse(parsedJson);
    if (!parsed.success) {
      return apiError("Invalid drafts payload", 400, "VALIDATION_ERROR");
    }
    drafts = parsed.data.drafts ?? [];
  }

  const guestId = getGuestIdFromRequest(req);

  try {
    const result = await mergeGuestAccount(session.user.id, guestId);
    const draftResult = await mergeLocalDrafts(session.user.id, drafts);

    const res = apiSuccess(
      {
        mergedCount: result.mergedCount,
        mergedDrafts: draftResult.mergedDrafts,
        skippedDrafts: draftResult.skippedDrafts,
      },
      200
    );

    // Clear guest_id cookie after merge
    res.cookies.set(GUEST_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: env.NODE_ENV === "production",
      maxAge: 0,
      expires: new Date(0),
    });

    return res;
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error(`[API:MERGE_GUEST:${requestId}]`, error);
    return apiError(
      "An unexpected error occurred",
      500,
      "INTERNAL_ERROR",
      undefined,
      undefined,
      requestId
    );
  }
}
