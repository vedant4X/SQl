import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { z } from "zod";
import { apiError, apiSuccess } from "@/server/api/response";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { MAX_DRAFT_LENGTH, PLAYGROUND_DRAFT_KEY } from "@/lib/drafts";

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return apiSuccess({ draftText: null, updatedAt: null }, 200);
  }

  try {
    const pool = getAppPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT draft_text, updated_at FROM user_drafts WHERE user_id = ? AND question_id = ?",
      [session.userId, PLAYGROUND_DRAFT_KEY]
    );

    if (rows.length === 0) {
      return apiSuccess({ draftText: null, updatedAt: null }, 200);
    }

    return apiSuccess(
      {
        draftText: String(rows[0].draft_text),
        updatedAt: new Date(rows[0].updated_at).toISOString(),
      },
      200
    );
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:PLAYGROUND:DRAFT:GET:${requestId}]`, err);
    return apiError("Failed to load playground draft.", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}

export async function PUT(req: Request) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return apiError("Sign in to sync playground drafts to your account.", 401, "AUTH_REQUIRED");
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return apiError("Invalid JSON request body.", 400, "INVALID_JSON");
  }

  const parsedDraft = z.object({ draftText: z.string() }).strict().safeParse(rawBody);
  if (!parsedDraft.success) {
    return apiError("draftText must be a string.", 400, "INVALID_INPUT");
  }
  const body = parsedDraft.data;

  if (body.draftText.length > MAX_DRAFT_LENGTH) {
    return apiError("Draft exceeds maximum allowed size (50KB).", 400, "DRAFT_TOO_LARGE");
  }

  try {
    const pool = getAppPool();
    const now = new Date();
    const nowFormatted = formatUtcDateTime(now);

    await pool.query(
      `INSERT INTO user_drafts (user_id, question_id, draft_text, updated_at)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE draft_text = VALUES(draft_text), updated_at = VALUES(updated_at)`,
      [session.userId, PLAYGROUND_DRAFT_KEY, body.draftText, nowFormatted]
    );

    return apiSuccess({ savedAt: now.toISOString() }, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:PLAYGROUND:DRAFT:PUT:${requestId}]`, err);
    return apiError("Failed to save playground draft.", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}
