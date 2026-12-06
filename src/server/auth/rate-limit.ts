import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";

function normalizeRateLimitKey(rawKey: string): string {
  if (rawKey.length <= 180) return rawKey;
  const hash = crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
  return `h:${hash}`;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfter?: number; // seconds remaining until window resets
}

/**
 * Checks and updates rate limits using a fixed-window algorithm stored in the rate_limits table.
 * Never locks an account permanently (Section 6).
 */
export async function checkRateLimit(
  rawKey: string,
  limit: number,
  windowSeconds: number,
  attempt = 0
): Promise<RateLimitResult> {
  const key = normalizeRateLimitKey(rawKey);
  const pool = getAppPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query<RowDataPacket[]>(
      "SELECT window_start, count FROM rate_limits WHERE `key` = ? FOR UPDATE",
      [key]
    );

    const now = new Date();

    if (rows.length === 0) {
      await conn.query(
        "INSERT INTO rate_limits (`key`, window_start, count) VALUES (?, ?, 1)",
        [key, formatUtcDateTime(now)]
      );
      await conn.commit();
      return { allowed: true };
    }

    const row = rows[0];
    const windowStart = new Date(row.window_start);
    const elapsedSeconds = (now.getTime() - windowStart.getTime()) / 1000;

    // Window has expired -> reset
    if (elapsedSeconds >= windowSeconds) {
      await conn.query(
        "UPDATE rate_limits SET window_start = ?, count = 1 WHERE `key` = ?",
        [formatUtcDateTime(now), key]
      );
      await conn.commit();
      return { allowed: true };
    }

    // Limit exceeded within current window
    if (row.count >= limit) {
      await conn.commit();
      const retryAfter = Math.max(1, Math.ceil(windowSeconds - elapsedSeconds));
      return { allowed: false, retryAfter };
    }

    // Increment count
    await conn.query(
      "UPDATE rate_limits SET count = count + 1 WHERE `key` = ?",
      [key]
    );
    await conn.commit();
    return { allowed: true };
  } catch (error: unknown) {
    await conn.rollback();
    const err = error as { errno?: number };
    // Retry on ER_LOCK_DEADLOCK (1213) caused by concurrent gap lock inserts
    if (err.errno === 1213 && attempt < 4) {
      await new Promise((r) => setTimeout(r, 25 + Math.random() * 50));
      return checkRateLimit(key, limit, windowSeconds, attempt + 1);
    }
    throw error;
  } finally {
    conn.release();
  }
}

/**
 * Helper to check rate limits for login attempts:
 * - 20 per 15 minutes per IP
 * - 10 per 15 minutes per identifier
 */
export async function checkLoginRateLimit(ip: string, identifier: string): Promise<RateLimitResult> {
  const ipResult = await checkRateLimit(`login:ip:${ip}`, 20, 15 * 60);
  if (!ipResult.allowed) return ipResult;

  const normalizedId = identifier.normalize("NFKC").trim().toLowerCase();
  const idResult = await checkRateLimit(`login:id:${normalizedId}`, 10, 15 * 60);
  if (!idResult.allowed) return idResult;

  return { allowed: true };
}

/**
 * Helper to check rate limits for registration attempts:
 * - 20 per hour per IP
 */
export async function checkRegisterRateLimit(ip: string): Promise<RateLimitResult> {
  return checkRateLimit(`register:ip:${ip}`, 20, 60 * 60);
}

/**
 * Helper to check rate limits for password reset submissions:
 * - 20 per 15 minutes per IP
 */
export async function checkResetRateLimit(ip: string): Promise<RateLimitResult> {
  return checkRateLimit(`reset:ip:${ip}`, 20, 15 * 60);
}

/**
 * Helper to check rate limits for forgot password sends:
 * - 10 per hour per IP
 * - 3 per hour per email
 */
export async function checkForgotRateLimit(ip: string, email: string): Promise<RateLimitResult> {
  const ipResult = await checkRateLimit(`forgot:ip:${ip}`, 10, 60 * 60);
  if (!ipResult.allowed) return ipResult;

  const emailResult = await checkRateLimit(`forgot:email:${email}`, 3, 60 * 60);
  if (!emailResult.allowed) return emailResult;

  return { allowed: true };
}
