import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import { env } from "@/server/env";

export const GUEST_COOKIE_NAME = "guest_id";
export const GUEST_COOKIE_MAX_AGE_SECONDS = 90 * 24 * 60 * 60; // 90 days

/**
 * Extracts the guest_id from cookie header if present.
 */
export function getGuestIdFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${GUEST_COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  const val = decodeURIComponent(match[1]).trim();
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

  // If user already owns a playground, do not overwrite; otherwise reassign the guest playground
  if (existingUserPlayground.length > 0) {
    return { mergedCount: 0 };
  }

  const [result] = await pool.query<ResultSetHeader>(
    "UPDATE playgrounds SET owner_type = 'user', owner_id = ? WHERE owner_type = 'guest' AND owner_id = ?",
    [userId, guestId]
  );

  return { mergedCount: result.affectedRows > 0 ? 1 : 0 };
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
