import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { escapeLikePattern, formatUtcDateTime, getAppPool } from "@/server/db";
import { runAllCleanups } from "@/server/cleanup";
import { teardownSandboxById } from "@/server/playground/provisioner";

export interface AdminStats {
  totalUsers: number;
  adminUsers: number;
  activeSessions: number;
  totalSubmissions: number;
  correctSubmissions: number;
  activePlaygrounds: number;
  guestPlaygrounds: number;
  userPlaygrounds: number;
  totalPlaygroundBytes: number;
}

export interface AdminAuditEntry {
  id: string;
  adminUserId: string;
  adminEmail: string | null;
  adminDisplayName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminUserLookupItem {
  id: string;
  email: string;
  username: string | null;
  displayName: string;
  role: "user" | "admin";
  timezone: string;
  createdAt: string;
  lastLoginAt: string | null;
  solvedCount: number;
  submissionCount: number;
  xpTotal: number;
}

export interface AdminSubmissionLookupItem {
  id: string;
  userId: string;
  userEmail: string;
  userDisplayName: string;
  questionId: string;
  verdict: "correct" | "incorrect" | "error" | "timeout";
  passed: number;
  total: number;
  runtimeMs: number;
  errorCode: string | null;
  querySnippet: string;
  createdAt: string;
}

export interface AdminPlaygroundItem {
  id: string;
  ownerType: "user" | "guest";
  ownerId: string;
  ownerEmail: string | null;
  ownerDisplayName: string | null;
  schemaName: string;
  dbUser: string | null;
  status: "active" | "provisioning" | "deleting";
  storageBytesUsed: number;
  tableCount: number;
  createdAt: string;
  lastUsedAt: string;
}

function parseDetailsJson(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export async function getAdminOverview() {
  const pool = getAppPool();

  const [userStatsRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       COUNT(*) AS total_users,
       SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admin_users
     FROM users`
  );

  const [sessionStatsRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS active_sessions
     FROM sessions
     WHERE revoked_at IS NULL AND expires_at > UTC_TIMESTAMP(3)`
  );

  const [subStatsRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       COUNT(*) AS total_submissions,
       SUM(CASE WHEN verdict = 'correct' THEN 1 ELSE 0 END) AS correct_submissions
     FROM submissions`
  );

  const [pgStatsRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       COUNT(*) AS total_playgrounds,
       SUM(CASE WHEN owner_type = 'guest' THEN 1 ELSE 0 END) AS guest_playgrounds,
       SUM(CASE WHEN owner_type = 'user' THEN 1 ELSE 0 END) AS user_playgrounds,
       COALESCE(SUM(storage_bytes_used), 0) AS total_bytes
     FROM playgrounds
     WHERE status = 'active'`
  );

  const [auditRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       a.id,
       a.admin_user_id,
       u.email AS admin_email,
       u.display_name AS admin_display_name,
       a.action,
       a.target_type,
       a.target_id,
       a.details_json,
       a.created_at
     FROM admin_audit_logs a
     LEFT JOIN users u ON u.id = a.admin_user_id
     ORDER BY a.created_at DESC
     LIMIT 25`
  );

  const cleanupPreview = await runAllCleanups({
    dryRun: true,
    batchSize: 500,
    maxBatches: 10,
  });

  const uRow = userStatsRows[0] || {};
  const sRow = sessionStatsRows[0] || {};
  const subRow = subStatsRows[0] || {};
  const pgRow = pgStatsRows[0] || {};

  const stats: AdminStats = {
    totalUsers: Number(uRow.total_users || 0),
    adminUsers: Number(uRow.admin_users || 0),
    activeSessions: Number(sRow.active_sessions || 0),
    totalSubmissions: Number(subRow.total_submissions || 0),
    correctSubmissions: Number(subRow.correct_submissions || 0),
    activePlaygrounds: Number(pgRow.total_playgrounds || 0),
    guestPlaygrounds: Number(pgRow.guest_playgrounds || 0),
    userPlaygrounds: Number(pgRow.user_playgrounds || 0),
    totalPlaygroundBytes: Number(pgRow.total_bytes || 0),
  };

  const auditLogs: AdminAuditEntry[] = auditRows.map((row) => ({
    id: String(row.id),
    adminUserId: String(row.admin_user_id),
    adminEmail: row.admin_email ? String(row.admin_email) : null,
    adminDisplayName: row.admin_display_name ? String(row.admin_display_name) : null,
    action: String(row.action),
    targetType: String(row.target_type),
    targetId: String(row.target_id),
    details: parseDetailsJson(row.details_json),
    createdAt: new Date(row.created_at).toISOString(),
  }));

  return {
    stats,
    cleanupPreview: cleanupPreview.counts,
    auditLogs,
  };
}

export async function lookupAdminUsers(
  queryText: string,
  limitInput = 25
): Promise<AdminUserLookupItem[]> {
  const pool = getAppPool();
  const limit = Math.min(Math.max(Math.trunc(limitInput), 1), 50);
  const trimmed = queryText.trim();
  const hasQuery = trimmed.length > 0;
  const escaped = hasQuery ? `%${escapeLikePattern(trimmed)}%` : "%";
  const escapedLower = hasQuery ? `%${escapeLikePattern(trimmed.toLowerCase())}%` : "%";

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       u.id,
       u.email,
       u.username,
       u.display_name,
       u.role,
       u.timezone,
       u.created_at,
       u.last_login_at,
       (SELECT COUNT(*) FROM question_progress qp WHERE qp.user_id = u.id AND qp.status = 'solved') AS solved_count,
       (SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id) AS submission_count,
       (SELECT COALESCE(SUM(xp.amount), 0) FROM xp_events xp WHERE xp.user_id = u.id) AS xp_total
     FROM users u
     WHERE (? = 0)
        OR u.id = ?
        OR u.email_normalized LIKE ? ESCAPE '\\\\'
        OR COALESCE(u.username_normalized, '') LIKE ? ESCAPE '\\\\'
        OR u.display_name LIKE ? ESCAPE '\\\\'
     ORDER BY u.created_at DESC
     LIMIT ?`,
    [hasQuery ? 1 : 0, trimmed, escapedLower, escapedLower, escaped, limit]
  );

  return rows.map((row) => ({
    id: String(row.id),
    email: String(row.email),
    username: row.username ? String(row.username) : null,
    displayName: String(row.display_name),
    role: row.role === "admin" ? "admin" : "user",
    timezone: String(row.timezone || "UTC"),
    createdAt: new Date(row.created_at).toISOString(),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    solvedCount: Number(row.solved_count || 0),
    submissionCount: Number(row.submission_count || 0),
    xpTotal: Number(row.xp_total || 0),
  }));
}

export async function lookupAdminSubmissions(
  queryText: string,
  verdictFilter: string,
  limitInput = 25
): Promise<AdminSubmissionLookupItem[]> {
  const pool = getAppPool();
  const limit = Math.min(Math.max(Math.trunc(limitInput), 1), 50);
  const trimmed = queryText.trim();
  const hasQuery = trimmed.length > 0;
  const escaped = hasQuery ? `%${escapeLikePattern(trimmed)}%` : "%";
  const escapedLower = hasQuery ? `%${escapeLikePattern(trimmed.toLowerCase())}%` : "%";
  const validVerdict = ["correct", "incorrect", "error", "timeout"].includes(verdictFilter)
    ? verdictFilter
    : "";

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       s.id,
       s.user_id,
       u.email AS user_email,
       u.display_name AS user_display_name,
       s.question_id,
       s.verdict,
       s.passed,
       s.total,
       s.runtime_ms,
       s.error_code,
       LEFT(s.query_text, 240) AS query_snippet,
       s.created_at
     FROM submissions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE ((? = '') OR s.verdict = ?)
       AND (
         (? = 0)
         OR s.id = ?
         OR s.user_id = ?
         OR s.question_id LIKE ? ESCAPE '\\\\'
         OR u.email_normalized LIKE ? ESCAPE '\\\\'
         OR u.display_name LIKE ? ESCAPE '\\\\'
       )
     ORDER BY s.created_at DESC
     LIMIT ?`,
    [
      validVerdict,
      validVerdict,
      hasQuery ? 1 : 0,
      trimmed,
      trimmed,
      escaped,
      escapedLower,
      escaped,
      limit,
    ]
  );

  return rows.map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    userEmail: String(row.user_email),
    userDisplayName: String(row.user_display_name),
    questionId: String(row.question_id),
    verdict: row.verdict as AdminSubmissionLookupItem["verdict"],
    passed: Number(row.passed || 0),
    total: Number(row.total || 0),
    runtimeMs: Number(row.runtime_ms || 0),
    errorCode: row.error_code ? String(row.error_code) : null,
    querySnippet: String(row.query_snippet || ""),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function lookupAdminPlaygrounds(
  queryText: string,
  ownerTypeFilter: string,
  limitInput = 25
): Promise<AdminPlaygroundItem[]> {
  const pool = getAppPool();
  const limit = Math.min(Math.max(Math.trunc(limitInput), 1), 50);
  const trimmed = queryText.trim();
  const hasQuery = trimmed.length > 0;
  const escaped = hasQuery ? `%${escapeLikePattern(trimmed)}%` : "%";
  const escapedLower = hasQuery ? `%${escapeLikePattern(trimmed.toLowerCase())}%` : "%";
  const validOwner = ownerTypeFilter === "user" || ownerTypeFilter === "guest" ? ownerTypeFilter : "";

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       p.id,
       p.owner_type,
       p.owner_id,
       u.email AS owner_email,
       u.display_name AS owner_display_name,
       p.schema_name,
       p.db_user,
       p.status,
       p.storage_bytes_used,
       p.table_count,
       p.created_at,
       p.last_used_at
     FROM playgrounds p
     LEFT JOIN users u ON p.owner_type = 'user' AND u.id = p.owner_id
     WHERE ((? = '') OR p.owner_type = ?)
       AND (
         (? = 0)
         OR p.id = ?
         OR p.owner_id = ?
         OR p.schema_name LIKE ? ESCAPE '\\\\'
         OR COALESCE(p.db_user, '') LIKE ? ESCAPE '\\\\'
         OR COALESCE(u.email_normalized, '') LIKE ? ESCAPE '\\\\'
       )
     ORDER BY p.last_used_at DESC
     LIMIT ?`,
    [
      validOwner,
      validOwner,
      hasQuery ? 1 : 0,
      trimmed,
      trimmed,
      escaped,
      escaped,
      escapedLower,
      limit,
    ]
  );

  return rows.map((row) => ({
    id: String(row.id),
    ownerType: row.owner_type === "guest" ? "guest" : "user",
    ownerId: String(row.owner_id),
    ownerEmail: row.owner_email ? String(row.owner_email) : null,
    ownerDisplayName: row.owner_display_name ? String(row.owner_display_name) : null,
    schemaName: String(row.schema_name),
    dbUser: row.db_user ? String(row.db_user) : null,
    status: row.status as AdminPlaygroundItem["status"],
    storageBytesUsed: Number(row.storage_bytes_used || 0),
    tableCount: Number(row.table_count || 0),
    createdAt: new Date(row.created_at).toISOString(),
    lastUsedAt: new Date(row.last_used_at).toISOString(),
  }));
}

export type DeletePlaygroundOutcome =
  | {
      ok: true;
      auditId: string;
      deletedId: string;
      schemaName: string;
      dbUser: string | null;
    }
  | {
      ok: false;
      code: "NOT_FOUND" | "CONFIRMATION_MISMATCH" | "TEARDOWN_FAILED";
      message: string;
    };

export async function deleteAdminPlayground(params: {
  id: string;
  confirmSchema: string;
  adminUserId: string;
}): Promise<DeletePlaygroundOutcome> {
  const pool = getAppPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id, owner_type, owner_id, schema_name, db_user FROM playgrounds WHERE id = ? LIMIT 1",
    [params.id]
  );

  if (rows.length === 0) {
    return { ok: false, code: "NOT_FOUND", message: "Playground not found." };
  }

  const row = rows[0];
  const schemaName = String(row.schema_name || "");
  if (params.confirmSchema !== schemaName) {
    return {
      ok: false,
      code: "CONFIRMATION_MISMATCH",
      message: "Confirmation schema name does not match the target playground.",
    };
  }

  const teardown = await teardownSandboxById(params.id);
  if (!teardown.deleted) {
    return {
      ok: false,
      code: "TEARDOWN_FAILED",
      message: "Playground could not be deleted or is already deleting.",
    };
  }

  const auditId = crypto.randomUUID();
  const details = JSON.stringify({
    schemaName: teardown.schemaName,
    dbUser: teardown.dbUser,
    ownerType: teardown.ownerType,
    ownerId: teardown.ownerId,
  });

  await pool.query(
    `INSERT INTO admin_audit_logs
       (id, admin_user_id, action, target_type, target_id, details_json, created_at)
     VALUES (?, ?, 'playground.delete', 'playground', ?, ?, ?)`,
    [auditId, params.adminUserId, params.id, details, formatUtcDateTime(new Date())]
  );

  return {
    ok: true,
    auditId,
    deletedId: params.id,
    schemaName,
    dbUser: teardown.dbUser,
  };
}
