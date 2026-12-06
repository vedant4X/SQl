import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { env } from "@/server/env";
import { getQuestion } from "@/server/curriculum/catalog";
import { MAX_DRAFT_LENGTH, PLAYGROUND_DRAFT_KEY } from "@/lib/drafts";
import { teardownSandboxById } from "@/server/playground/provisioner";

export const GUEST_COOKIE_NAME = "guest_id";
export const GUEST_COOKIE_MAX_AGE_SECONDS = 90 * 24 * 60 * 60; // 90 days

export interface LocalDraftMergePayload {
  key: string;
  draftText: string;
  updatedAt?: string | null;
}

/**
 * Extracts the guest_id from cookie header if present.
 */
export function getGuestIdFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${GUEST_COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  let val = "";
  try {
    val = decodeURIComponent(match[1]).trim();
  } catch {
    return null;
  }
  // Ensure valid UUID format
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)) {
    return null;
  }
  return val;
}

/**
 * Merges a guest session into an authenticated user's account (Section 11B).
 * Looks for any playground row owned by guest_id and reassigns it to user_id.
 * Returns { mergedCount } (0 or 1 in v1).
 */
export async function mergeGuestAccount(
  userId: string,
  guestId: string | null
): Promise<{ mergedCount: number }> {
  if (!guestId) {
    return { mergedCount: 0 };
  }

  const pool = getAppPool();

  // Check if user already has a playground
  const [existingUserPlayground] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM playgrounds WHERE owner_type = 'user' AND owner_id = ? LIMIT 1",
    [userId]
  );

  // If user already owns a playground, discard and tear down any orphaned guest sandbox cleanly
  if (existingUserPlayground.length > 0) {
    const [guestPlaygrounds] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM playgrounds WHERE owner_type = 'guest' AND owner_id = ?",
      [guestId]
    );
    for (const gp of guestPlaygrounds) {
      await teardownSandboxById(String(gp.id)).catch(() => {});
    }
    return { mergedCount: 0 };
  }

  const [result] = await pool.query<ResultSetHeader>(
    "UPDATE playgrounds SET owner_type = 'user', owner_id = ? WHERE owner_type = 'guest' AND owner_id = ?",
    [userId, guestId]
  );

  return { mergedCount: result.affectedRows > 0 ? 1 : 0 };
}

/**
 * Merges guest localStorage drafts (question drafts and __playground__) into
 * quro_app.user_drafts without ever overwriting a newer or equal account draft.
 */
export async function mergeLocalDrafts(
  userId: string,
  drafts: LocalDraftMergePayload[]
): Promise<{ mergedDrafts: number; skippedDrafts: number }> {
  if (!Array.isArray(drafts) || drafts.length === 0) {
    return { mergedDrafts: 0, skippedDrafts: 0 };
  }

  // Deduplicate incoming drafts by key keeping the latest valid timestamp
  const deduped = new Map<string, { draftText: string; updatedAtMs: number | null }>();
  let skippedDrafts = 0;

  for (const item of drafts) {
    if (!item || typeof item.key !== "string" || typeof item.draftText !== "string") {
      skippedDrafts += 1;
      continue;
    }
    const key = item.key.trim();
    const isAllowedKey = key === PLAYGROUND_DRAFT_KEY || Boolean(getQuestion(key));
    if (!isAllowedKey || item.draftText.length > MAX_DRAFT_LENGTH) {
      skippedDrafts += 1;
      continue;
    }

    let updatedAtMs: number | null = null;
    if (typeof item.updatedAt === "string" && item.updatedAt.trim().length > 0) {
      const parsed = Date.parse(item.updatedAt);
      if (!Number.isNaN(parsed)) {
        // Clamp extreme clock skew (> 24h in future) so bogus clocks cannot force-overwrite future sessions
        const maxAllowedMs = Date.now() + 24 * 60 * 60 * 1000;
        updatedAtMs = Math.min(parsed, maxAllowedMs);
      }
    }

    const prev = deduped.get(key);
    if (!prev || (updatedAtMs !== null && (prev.updatedAtMs === null || updatedAtMs > prev.updatedAtMs))) {
      deduped.set(key, { draftText: item.draftText, updatedAtMs });
    }
  }

  if (deduped.size === 0) {
    return { mergedDrafts: 0, skippedDrafts };
  }

  const keys = Array.from(deduped.keys());
  const pool = getAppPool();
  const conn = await pool.getConnection();
  let mergedDrafts = 0;

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query<RowDataPacket[]>(
      "SELECT question_id, updated_at FROM user_drafts WHERE user_id = ? AND question_id IN (?) FOR UPDATE",
      [userId, keys]
    );

    const existingMap = new Map<string, number>();
    for (const row of existingRows) {
      existingMap.set(String(row.question_id), new Date(row.updated_at).getTime());
    }

    const nowMs = Date.now();

    for (const [key, incoming] of deduped.entries()) {
      const existingMs = existingMap.get(key);

      if (existingMs !== undefined) {
        // Never overwrite an account draft if the local draft lacks a timestamp or is older/equal
        if (incoming.updatedAtMs === null || incoming.updatedAtMs <= existingMs) {
          skippedDrafts += 1;
          continue;
        }

        await conn.query(
          "UPDATE user_drafts SET draft_text = ?, updated_at = ? WHERE user_id = ? AND question_id = ?",
          [incoming.draftText, formatUtcDateTime(new Date(incoming.updatedAtMs)), userId, key]
        );
        mergedDrafts += 1;
      } else {
        const writeMs = incoming.updatedAtMs ?? nowMs;
        await conn.query(
          `INSERT INTO user_drafts (user_id, question_id, draft_text, updated_at)
           VALUES (?, ?, ?, ?)`,
          [userId, key, incoming.draftText, formatUtcDateTime(new Date(writeMs))]
        );
        mergedDrafts += 1;
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return { mergedDrafts, skippedDrafts };
}

/**
 * Cookie options for guest_id.
 */
export function getGuestCookieOptions() {
  return {
    name: GUEST_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: env.NODE_ENV === "production",
    maxAge: GUEST_COOKIE_MAX_AGE_SECONDS,
  };
}
