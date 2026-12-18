import crypto from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { env } from "@/server/env";
import { normalizeEmail, validatePassword } from "@/server/auth/validation";
import { hashPassword } from "@/server/auth/passwords";
import { revokeAllUserSessions } from "@/server/auth/session";
import { sendPasswordResetEmail } from "@/server/email";

export const GENERIC_FORGOT_MESSAGE = "If that email is registered, a code was sent.";

/**
 * Computes HMAC-SHA256 for a 6-digit OTP code using OTP_HMAC_SECRET.
 */
export function hashOtpCode(code: string): string {
  return crypto.createHmac("sha256", env.OTP_HMAC_SECRET).update(code).digest("hex");
}

/**
 * Initiates password reset for a given email (Section 6 & 8).
 * Always returns the same generic message.
 * Generates a 6-digit code valid for 10 minutes, allows 5 attempts, single-use.
 */
export async function requestPasswordReset(rawEmail: string): Promise<{ message: string }> {
  const emailNormalized = normalizeEmail(rawEmail);
  const pool = getAppPool();

  const [users] = await pool.query<RowDataPacket[]>(
    "SELECT id, email FROM users WHERE email_normalized = ? AND password_hash IS NOT NULL LIMIT 1",
    [emailNormalized]
  );

  if (users.length > 0) {
    const user = users[0];
    const code = crypto.randomInt(100000, 1000000).toString();
    const codeHash = hashOtpCode(code);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes

    // Invalidate any older unconsumed reset OTPs for this user
    await pool.query(
      "UPDATE email_otps SET consumed_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND purpose = 'password_reset' AND consumed_at IS NULL",
      [user.id]
    );

    const otpId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO email_otps (id, user_id, purpose, code_hash, expires_at, attempts, consumed_at, created_at)
       VALUES (?, ?, 'password_reset', ?, ?, 0, NULL, ?)`,
      [
        otpId,
        user.id,
        codeHash,
        formatUtcDateTime(expiresAt),
        formatUtcDateTime(now),
      ]
    );

    try {
      await sendPasswordResetEmail({ to: user.email, code });
    } catch (err) {
      // Mark undelivered OTP consumed and avoid leaking account existence via 500 response
      await pool
        .query("UPDATE email_otps SET consumed_at = UTC_TIMESTAMP(3) WHERE id = ?", [otpId])
        .catch(() => {});
      console.error(
        "[AUTH:FORGOT] Email dispatch failed:",
        err instanceof Error ? err.message : err
      );
    }
  }

  return { message: GENERIC_FORGOT_MESSAGE };
}

/**
 * Resets user password using a verified 6-digit OTP code (Section 6 & 8).
 * Timing-safe HMAC comparison, max 5 attempts, revokes all sessions on success.
 */
export async function resetPasswordWithCode(
  rawEmail: string,
  code: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const pwdValidation = validatePassword(newPassword);
  if (!pwdValidation.valid) {
    return { success: false, error: pwdValidation.error || "Password does not meet requirements" };
  }

  if (!/^\d{6}$/.test(code)) {
    return { success: false, error: "Invalid or expired reset code" };
  }

  const emailNormalized = normalizeEmail(rawEmail);
  const pool = getAppPool();

  const [users] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM users WHERE email_normalized = ? AND password_hash IS NOT NULL LIMIT 1",
    [emailNormalized]
  );

  if (users.length === 0) {
    return { success: false, error: "Invalid or expired reset code" };
  }

  const userId = users[0].id;
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [otps] = await conn.query<RowDataPacket[]>(
      `SELECT id, code_hash, attempts, expires_at 
       FROM email_otps 
       WHERE user_id = ? 
         AND purpose = 'password_reset' 
         AND consumed_at IS NULL 
         AND expires_at > UTC_TIMESTAMP(3) 
       ORDER BY created_at DESC 
       LIMIT 1
       FOR UPDATE`,
      [userId]
    );

    if (otps.length === 0) {
      await conn.commit();
      return { success: false, error: "Invalid or expired reset code" };
    }

    const otp = otps[0];

    if (otp.attempts >= 5) {
      await conn.commit();
      return { success: false, error: "Invalid or expired reset code" };
    }

    const candidateHash = hashOtpCode(code);
    const bufCandidate = Buffer.from(candidateHash, "hex");
    const bufStored = Buffer.from(otp.code_hash, "hex");

    const isMatch =
      bufCandidate.length === bufStored.length &&
      crypto.timingSafeEqual(bufCandidate, bufStored);

    if (!isMatch) {
      await conn.query(
        "UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?",
        [otp.id]
      );
      await conn.commit();
      return { success: false, error: "Invalid or expired reset code" };
    }

    // Mark consumed atomically inside the row-locked transaction
    await conn.query(
      "UPDATE email_otps SET consumed_at = UTC_TIMESTAMP(3) WHERE id = ?",
      [otp.id]
    );

    // Update password
    const newHash = await hashPassword(newPassword);
    const [updated] = await conn.query<ResultSetHeader>(
      "UPDATE users SET password_hash = ?, updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND password_hash IS NOT NULL",
      [newHash, userId]
    );

    await conn.commit();
    if (updated.affectedRows === 0) {
      return { success: false, error: "Invalid or expired reset code" };
    }
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  // Revoke all existing sessions
  await revokeAllUserSessions(userId);

  return { success: true };
}
