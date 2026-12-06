import crypto from "node:crypto";
import { cache } from "react";
import type { RowDataPacket } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { env } from "@/server/env";

export const SESSION_COOKIE_NAME = "quro_session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface SessionUser {
  id: string;
  email: string;
  username: string | null;
  displayName: string;
  role: "user" | "admin";
  timezone: string;
  createdAt: string;
}

export interface SessionData {
  id: string;
  userId: string;
  expiresAt: string;
  user: SessionUser;
}

/**
 * Hash session token with SHA-256 for safe database storage.
 */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Creates a new session with 32 cryptographically random bytes, base64url encoded.
 * Stores only the SHA-256 hash in the database (Section 6).
 */
export async function createSession(
  userId: string,
  userAgent = "unknown"
): Promise<{ token: string; expiresAt: Date; sessionId: string }> {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const sessionId = crypto.randomUUID();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000);

  const pool = getAppPool();
  await pool.query(
    `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_seen_at, user_agent, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
    [
      sessionId,
      userId,
      tokenHash,
      formatUtcDateTime(now),
      formatUtcDateTime(expiresAt),
      formatUtcDateTime(now),
      userAgent.slice(0, 255),
    ]
  );

  return { token, expiresAt, sessionId };
}

/**
 * Validates a session token:
 * Must be unrevoked (revoked_at IS NULL) and unexpired (expires_at > UTC_TIMESTAMP(3)).
 * Updates last_seen_at on validation.
 */
export const validateSession = cache(async function validateSession(
  token: string
): Promise<SessionData | null> {
  if (!token || typeof token !== "string") return null;

  const tokenHash = hashToken(token);
  const pool = getAppPool();

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT 
       s.id AS session_id,
       s.user_id,
       s.expires_at,
       u.id AS u_id,
       u.email,
       u.username,
       u.display_name,
       u.role,
       u.timezone,
       u.created_at AS u_created_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > UTC_TIMESTAMP(3)
     LIMIT 1`,
    [tokenHash]
  );

  if (rows.length === 0) {
    return null;
  }

  const row = rows[0];

  // Update last_seen_at asynchronously
  pool.query(
    "UPDATE sessions SET last_seen_at = UTC_TIMESTAMP(3) WHERE id = ?",
    [row.session_id]
  ).catch((err) => {
    console.error("Failed to update session last_seen_at:", err);
  });

  return {
    id: row.session_id,
    userId: row.user_id,
    expiresAt: new Date(row.expires_at).toISOString(),
    user: {
      id: row.u_id,
      email: row.email,
      username: row.username,
      displayName: row.display_name,
      role: row.role,
      timezone: row.timezone,
      createdAt: new Date(row.u_created_at).toISOString(),
    },
  };
});

/**
 * Revokes the session with the specified token.
 */
export async function revokeSession(token: string): Promise<void> {
  const tokenHash = hashToken(token);
  const pool = getAppPool();
  await pool.query(
    "UPDATE sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE token_hash = ?",
    [tokenHash]
  );
}

/**
 * Revokes all sessions for a user (e.g. after password reset or password change).
 * If exceptToken is provided, that token is spared.
 */
export async function revokeAllUserSessions(userId: string, exceptToken?: string): Promise<void> {
  const pool = getAppPool();
  if (exceptToken) {
    const exceptHash = hashToken(exceptToken);
    await pool.query(
      "UPDATE sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND token_hash != ?",
      [userId, exceptHash]
    );
  } else {
    await pool.query(
      "UPDATE sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ?",
      [userId]
    );
  }
}

/**
 * Helper to get the active session from an incoming Request.
 */
export async function getSessionFromRequest(req: Request): Promise<SessionData | null> {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  let token = "";
  try {
    token = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return validateSession(token);
}

/**
 * Default cookie options for quro_session.
 */
export function getSessionCookieOptions(expiresAt: Date) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: env.NODE_ENV === "production",
    expires: expiresAt,
  };
}
