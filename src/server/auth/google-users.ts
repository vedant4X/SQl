import { randomUUID } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getAppPool } from "@/server/db/pools";
import type { GoogleIdentity } from "./google";
import type { SessionData } from "./session";
import { normalizeEmail } from "./validation";

export async function findOrCreateGoogleUser(identity: GoogleIdentity): Promise<string | null> {
  const pool = getAppPool();
  const lookup = "SELECT id FROM users WHERE google_subject = ? LIMIT 1";
  const [existing] = await pool.query<RowDataPacket[]>(lookup, [identity.subject]);
  if (existing.length) return existing[0].id;

  const id = randomUUID();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      `INSERT INTO users (id, email, email_normalized, google_subject, display_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
      [id, identity.email, identity.emailNormalized, identity.subject, identity.displayName]
    );
    await connection.query(
      "INSERT INTO user_settings (user_id, updated_at) VALUES (?, UTC_TIMESTAMP(3))", [id]
    );
    await connection.commit();
    return id;
  } catch (error) {
    await connection.rollback();
    if ((error as { code?: string }).code !== "ER_DUP_ENTRY") throw error;
  } finally {
    connection.release();
  }

  // Another callback may have created this identity. An email collision alone cannot grant access.
  const [concurrent] = await pool.query<RowDataPacket[]>(lookup, [identity.subject]);
  return concurrent[0]?.id ?? null;
}

export async function linkGoogleUser(identity: GoogleIdentity, session: SessionData): Promise<boolean> {
  if (normalizeEmail(session.user.email) !== identity.emailNormalized) return false;
  try {
    const [result] = await getAppPool().query<ResultSetHeader>(
      `UPDATE users u INNER JOIN sessions s ON s.user_id = u.id
       SET u.google_subject = ?, u.password_hash = NULL, u.updated_at = UTC_TIMESTAMP(3)
       WHERE u.id = ? AND s.id = ? AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP(3)
         AND (u.google_subject IS NULL OR u.google_subject = ?)`,
      [identity.subject, session.userId, session.id, identity.subject]
    );
    return result.affectedRows > 0;
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") return false;
    throw error;
  }
}
