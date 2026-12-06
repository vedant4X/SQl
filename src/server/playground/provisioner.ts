import crypto from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import {
  createSandboxConnection,
  formatUtcDateTime,
  getAppPool,
  getSandboxMgrPool,
} from "@/server/db";
import type { PlaygroundRow } from "@/server/db/types";
import { env } from "@/server/env";
import { decryptSandboxSecret, encryptSandboxSecret } from "./crypto";

export type SandboxOwnerType = "user" | "guest";

export interface SandboxQuotas {
  maxBytes: number;
  maxTables: number;
  idleTtlHours: number;
}

export interface ProvisionedSandbox {
  id: string;
  ownerType: SandboxOwnerType;
  ownerId: string;
  schemaName: string;
  dbUser: string;
  dbPassword: string;
  storageBytesUsed: number;
  tableCount: number;
  createdNewly: boolean;
}

const SANDBOX_SCHEMA_RE = /^play_[0-9a-f]{12,32}$/;
const SANDBOX_MANAGED_USER_RE = /^qp_[0-9a-f]{16}$/;

export function getSandboxQuotas(ownerType: SandboxOwnerType): SandboxQuotas {
  if (ownerType === "guest") {
    return {
      maxBytes: env.PLAYGROUND_GUEST_MAX_BYTES,
      maxTables: env.PLAYGROUND_GUEST_MAX_TABLES,
      idleTtlHours: 24 * 7,
    };
  }
  return {
    maxBytes: env.PLAYGROUND_USER_MAX_BYTES,
    maxTables: env.PLAYGROUND_USER_MAX_TABLES,
    idleTtlHours: 24 * 30,
  };
}

/**
 * Kills any active MySQL connections or queries owned by a given sandbox user.
 */
export async function killAllSandboxConnections(dbUser: string): Promise<void> {
  if (!/^qp_[a-z0-9_]+$/i.test(dbUser)) return;
  const mgrPool = getSandboxMgrPool();
  const [procs] = await mgrPool.query<RowDataPacket[]>(
    "SELECT ID FROM information_schema.PROCESSLIST WHERE USER = ?",
    [dbUser]
  );
  for (const proc of procs) {
    const id = Number(proc.ID);
    if (Number.isInteger(id) && id > 0) {
      try {
        await mgrPool.query("KILL ?", [id]);
      } catch {
        // thread may already have exited
      }
    }
  }
}

/**
 * Kills a single running query thread only if it currently belongs to `expectedDbUser`.
 */
export async function killSandboxQuery(
  threadId: number,
  expectedDbUser: string,
  sameUserCreds?: { dbPassword: string; schemaName: string }
): Promise<void> {
  if (!Number.isInteger(threadId) || threadId <= 0) return;
  const mgrPool = getSandboxMgrPool();
  try {
    const [rows] = await mgrPool.query<RowDataPacket[]>(
      "SELECT ID FROM information_schema.PROCESSLIST WHERE ID = ? AND USER = ? LIMIT 1",
      [threadId, expectedDbUser]
    );
    if (rows.length > 0) {
      await mgrPool.query("KILL QUERY ?", [threadId]);
      return;
    }
  } catch {
    // mgrPool may lack CONNECTION_ADMIN on managed MySQL; try same-user connection below
  }

  if (sameUserCreds && SANDBOX_MANAGED_USER_RE.test(expectedDbUser)) {
    let conn = null;
    try {
      conn = await createSandboxConnection(
        expectedDbUser,
        sameUserCreds.dbPassword,
        sameUserCreds.schemaName
      );
      await conn.query("KILL QUERY ?", [threadId]);
    } catch {
      // thread already completed or connection limit reached
    } finally {
      if (conn) await conn.end().catch(() => {});
    }
  }
}

let cachedPartialRevokes: boolean | null = null;

async function isPartialRevokesEnabled(): Promise<boolean> {
  if (cachedPartialRevokes !== null) return cachedPartialRevokes;
  try {
    const mgrPool = getSandboxMgrPool();
    const [rows] = await mgrPool.query<RowDataPacket[]>(
      "SHOW VARIABLES WHERE Variable_name = 'partial_revokes'"
    );
    cachedPartialRevokes = String(rows[0]?.Value || "").toUpperCase() === "ON";
  } catch {
    cachedPartialRevokes = false;
  }
  return cachedPartialRevokes;
}

async function provisionMysqlSchemaAndUser(
  schemaName: string,
  dbUser: string,
  rawPassword: string
): Promise<void> {
  const mgrPool = getSandboxMgrPool();
  const partialRevokes = await isPartialRevokesEnabled();
  const grantSchemaTarget = partialRevokes ? schemaName : schemaName.replace(/_/g, "\\_");

  await mgrPool.query(
    `CREATE DATABASE IF NOT EXISTS \`${schemaName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`
  );
  await mgrPool.query(`CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?`, [dbUser, rawPassword]);
  await mgrPool.query(
    `ALTER USER ?@'%' IDENTIFIED BY ? WITH MAX_USER_CONNECTIONS 3`,
    [dbUser, rawPassword]
  );
  try {
    await mgrPool.query(`REVOKE ALL PRIVILEGES, GRANT OPTION FROM ?@'%'`, [dbUser]);
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
    if (code !== "ER_DB_ACCESS_DENIED" && code !== "ER_SPECIFIC_ACCESS_DENIED_ERROR") {
      throw err;
    }
    const [grantRows] = await mgrPool.query<RowDataPacket[]>(`SHOW GRANTS FOR ?@'%'`, [dbUser]);
    for (const row of grantRows) {
      const grantSql = String(Object.values(row)[0] || "");
      const m = grantSql.match(/^GRANT\s+(.+?)\s+ON\s+(.+?)\s+TO\s+/i);
      if (!m) continue;
      const privs = m[1].trim();
      const target = m[2].trim();
      if (privs.toUpperCase() === "USAGE" && target === "*.*") continue;
      await mgrPool.query(`REVOKE ${privs} ON ${target} FROM ?@'%'`, [dbUser]);
    }
  }
  await mgrPool.query(
    `GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, CREATE TEMPORARY TABLES ON \`${grantSchemaTarget}\`.* TO ?@'%'`,
    [dbUser]
  );
  try {
    await mgrPool.query("FLUSH PRIVILEGES");
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
    if (code !== "ER_SPECIFIC_ACCESS_DENIED_ERROR") {
      throw err;
    }
  }
}

async function dropMysqlSchemaAndUser(schemaName: string | null, dbUser: string | null): Promise<void> {
  const mgrPool = getSandboxMgrPool();
  if (dbUser && SANDBOX_MANAGED_USER_RE.test(dbUser)) {
    await killAllSandboxConnections(dbUser);
    await mgrPool.query(`DROP USER IF EXISTS ?@'%'`, [dbUser]);
  }
  if (schemaName && SANDBOX_SCHEMA_RE.test(schemaName)) {
    await mgrPool.query(`DROP DATABASE IF EXISTS \`${schemaName}\``);
  }
}

export async function findActiveSandboxRow(
  ownerType: SandboxOwnerType,
  ownerId: string
): Promise<PlaygroundRow | null> {
  const appPool = getAppPool();
  const [rows] = await appPool.query<RowDataPacket[]>(
    `SELECT * FROM playgrounds
     WHERE owner_type = ? AND owner_id = ? AND status = 'active'
     LIMIT 1`,
    [ownerType, ownerId]
  );
  if (rows.length === 0) return null;
  return rows[0] as PlaygroundRow;
}

/**
 * Lazily provisions or retrieves a caller's dedicated MySQL schema and isolated MySQL user.
 * Protected by a per-owner advisory lock so concurrent requests never double-provision.
 */
export async function getOrCreateSandbox(
  ownerType: SandboxOwnerType,
  ownerId: string
): Promise<ProvisionedSandbox> {
  const existing = await findActiveSandboxRow(ownerType, ownerId);
  if (existing && existing.db_user && existing.db_password_enc) {
    return {
      id: existing.id,
      ownerType,
      ownerId,
      schemaName: existing.schema_name,
      dbUser: existing.db_user,
      dbPassword: decryptSandboxSecret(existing.db_password_enc),
      storageBytesUsed: Number(existing.storage_bytes_used || 0),
      tableCount: Number(existing.table_count || 0),
      createdNewly: false,
    };
  }

  const appPool = getAppPool();
  const lockConn = await appPool.getConnection();
  const lockKey = `quro_pg_${ownerType}_${ownerId}`.slice(0, 64);

  try {
    const [lockRows] = await lockConn.query<RowDataPacket[]>("SELECT GET_LOCK(?, 5) AS acquired", [
      lockKey,
    ]);
    if (Number(lockRows[0]?.acquired || 0) !== 1) {
      throw new Error("Sandbox provisioning timed out waiting for lock.");
    }

    // Double-check after acquiring lock
    const rechecked = await findActiveSandboxRow(ownerType, ownerId);
    if (rechecked && rechecked.db_user && rechecked.db_password_enc) {
      return {
        id: rechecked.id,
        ownerType,
        ownerId,
        schemaName: rechecked.schema_name,
        dbUser: rechecked.db_user,
        dbPassword: decryptSandboxSecret(rechecked.db_password_enc),
        storageBytesUsed: Number(rechecked.storage_bytes_used || 0),
        tableCount: Number(rechecked.table_count || 0),
        createdNewly: false,
      };
    }

    const suffix = crypto.randomBytes(8).toString("hex");
    const schemaName =
      rechecked && SANDBOX_SCHEMA_RE.test(rechecked.schema_name)
        ? rechecked.schema_name
        : `play_${suffix}`;
    const dbUser = `qp_${suffix}`;
    const rawPassword = crypto.randomBytes(24).toString("base64url");
    const encPassword = encryptSandboxSecret(rawPassword);
    const nowStr = formatUtcDateTime(new Date());

    await provisionMysqlSchemaAndUser(schemaName, dbUser, rawPassword);

    try {
      if (rechecked) {
        await appPool.query(
          `UPDATE playgrounds
           SET schema_name = ?, db_user = ?, db_password_enc = ?, status = 'active', last_used_at = ?
           WHERE id = ?`,
          [schemaName, dbUser, encPassword, nowStr, rechecked.id]
        );
        return {
          id: rechecked.id,
          ownerType,
          ownerId,
          schemaName,
          dbUser,
          dbPassword: rawPassword,
          storageBytesUsed: Number(rechecked.storage_bytes_used || 0),
          tableCount: Number(rechecked.table_count || 0),
          createdNewly: true,
        };
      }

      const id = crypto.randomUUID();
      await appPool.query(
        `INSERT INTO playgrounds
         (id, owner_type, owner_id, schema_name, db_user, db_password_enc, status, storage_bytes_used, table_count, created_at, last_used_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', 0, 0, ?, ?)`,
        [id, ownerType, ownerId, schemaName, dbUser, encPassword, nowStr, nowStr]
      );

      return {
        id,
        ownerType,
        ownerId,
        schemaName,
        dbUser,
        dbPassword: rawPassword,
        storageBytesUsed: 0,
        tableCount: 0,
        createdNewly: true,
      };
    } catch (err) {
      await dropMysqlSchemaAndUser(schemaName, dbUser).catch(() => {});
      throw err;
    }
  } finally {
    try {
      await lockConn.query("SELECT RELEASE_LOCK(?)", [lockKey]);
    } catch {
      // ignore
    }
    lockConn.release();
  }
}

/**
 * Clears all tables in the sandbox schema while preserving the dedicated credentials.
 */
export async function resetSandbox(
  ownerType: SandboxOwnerType,
  ownerId: string
): Promise<ProvisionedSandbox> {
  const sandbox = await getOrCreateSandbox(ownerType, ownerId);
  await killAllSandboxConnections(sandbox.dbUser);

  const conn = await createSandboxConnection(
    sandbox.dbUser,
    sandbox.dbPassword,
    sandbox.schemaName
  );

  try {
    const [tables] = await conn.query<RowDataPacket[]>(
      `SELECT TABLE_NAME AS tableName
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`,
      [sandbox.schemaName]
    );

    if (tables.length > 0) {
      await conn.query("SET FOREIGN_KEY_CHECKS = 0");
      for (const t of tables) {
        const tableName = String(t.tableName || "");
        const escaped = tableName.replace(/`/g, "``");
        await conn.query(`DROP TABLE IF EXISTS \`${escaped}\``);
      }
      await conn.query("SET FOREIGN_KEY_CHECKS = 1");
    }
  } finally {
    await conn.end();
  }

  const appPool = getAppPool();
  await appPool.query(
    `UPDATE playgrounds
     SET storage_bytes_used = 0, table_count = 0, last_used_at = ?
     WHERE id = ?`,
    [formatUtcDateTime(new Date()), sandbox.id]
  );

  return {
    ...sandbox,
    storageBytesUsed: 0,
    tableCount: 0,
  };
}

/**
 * Safely tears down a recorded playground's MySQL user, matching play_* schema, and playgrounds row.
 * Refuses to drop any schema that does not match the managed play_ pattern.
 */
export async function teardownSandboxById(playgroundId: string): Promise<{
  deleted: boolean;
  schemaName: string | null;
  dbUser: string | null;
  ownerType: SandboxOwnerType | null;
  ownerId: string | null;
}> {
  const appPool = getAppPool();
  const [rows] = await appPool.query<RowDataPacket[]>(
    "SELECT id, owner_type, owner_id, schema_name, db_user FROM playgrounds WHERE id = ? LIMIT 1",
    [playgroundId]
  );
  if (rows.length === 0) {
    return {
      deleted: false,
      schemaName: null,
      dbUser: null,
      ownerType: null,
      ownerId: null,
    };
  }

  const row = rows[0];
  const schemaName = String(row.schema_name || "");
  if (!SANDBOX_SCHEMA_RE.test(schemaName)) {
    throw new Error(`Refusing to drop non-managed schema: ${schemaName}`);
  }

  const dbUser = row.db_user ? String(row.db_user) : null;
  const [claim] = await appPool.query<ResultSetHeader>(
    "UPDATE playgrounds SET status = 'deleting' WHERE id = ? AND status != 'deleting'",
    [playgroundId]
  );
  if (claim.affectedRows === 0) {
    return {
      deleted: false,
      schemaName: null,
      dbUser: null,
      ownerType: null,
      ownerId: null,
    };
  }

  await dropMysqlSchemaAndUser(schemaName, dbUser);
  await appPool.query("DELETE FROM playgrounds WHERE id = ?", [playgroundId]);
  return {
    deleted: true,
    schemaName,
    dbUser,
    ownerType: row.owner_type as SandboxOwnerType,
    ownerId: String(row.owner_id),
  };
}

export interface CleanupSandboxOptions {
  dryRun?: boolean;
  batchSize?: number;
  maxBatches?: number;
}

export interface CleanupSandboxResult {
  expiredRemoved: number;
  guestRemoved: number;
  userRemoved: number;
  schemasDropped: number;
  dbUsersDropped: number;
  hasMore: boolean;
}

/**
 * Deletes expired guest (>7d idle) and user (>30d idle) playgrounds recorded in `playgrounds`
 * in bounded batches, dropping ONLY matching `play_*` schemas and `qp_*` DB users.
 */
export async function cleanupExpiredSandboxes(
  options: CleanupSandboxOptions = {}
): Promise<CleanupSandboxResult> {
  const appPool = getAppPool();
  const dryRun = Boolean(options.dryRun);
  const batchSize = Math.min(Math.max(Math.trunc(options.batchSize ?? 100), 1), 500);
  const maxBatches = Math.min(Math.max(Math.trunc(options.maxBatches ?? 10), 1), 100);

  if (dryRun) {
    const [countRows] = await appPool.query<RowDataPacket[]>(
      `SELECT
         id,
         owner_type,
         schema_name,
         db_user
       FROM playgrounds
       WHERE status != 'provisioning'
         AND (
           (owner_type = 'guest' AND last_used_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY)
           OR (owner_type = 'user' AND last_used_at < UTC_TIMESTAMP(3) - INTERVAL 30 DAY)
         )
         AND schema_name REGEXP '^play_[0-9a-f]{12,32}$'
       ORDER BY last_used_at ASC
       LIMIT ?`,
      [batchSize * maxBatches + 1]
    );

    const limited = countRows.slice(0, batchSize * maxBatches);
    const hasMore = countRows.length > batchSize * maxBatches;
    const guestRemoved = limited.filter((r) => r.owner_type === "guest").length;
    const userRemoved = limited.filter((r) => r.owner_type === "user").length;
    const dbUsersCount = limited.filter(
      (r) => r.db_user && SANDBOX_MANAGED_USER_RE.test(String(r.db_user))
    ).length;

    return {
      expiredRemoved: limited.length,
      guestRemoved,
      userRemoved,
      schemasDropped: limited.length,
      dbUsersDropped: dbUsersCount,
      hasMore,
    };
  }

  let expiredRemoved = 0;
  let guestRemoved = 0;
  let userRemoved = 0;
  let schemasDropped = 0;
  let dbUsersDropped = 0;
  let hasMore = false;

  for (let batch = 0; batch < maxBatches; batch++) {
    const [expiredRows] = await appPool.query<RowDataPacket[]>(
      `SELECT id FROM playgrounds
       WHERE status != 'provisioning'
         AND (
           (owner_type = 'guest' AND last_used_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY)
           OR (owner_type = 'user' AND last_used_at < UTC_TIMESTAMP(3) - INTERVAL 30 DAY)
         )
         AND schema_name REGEXP '^play_[0-9a-f]{12,32}$'
       ORDER BY last_used_at ASC
       LIMIT ?`,
      [batchSize]
    );

    if (expiredRows.length === 0) {
      hasMore = false;
      break;
    }

    for (const r of expiredRows) {
      const res = await teardownSandboxById(String(r.id));
      if (res.deleted) {
        expiredRemoved += 1;
        if (res.ownerType === "guest") guestRemoved += 1;
        if (res.ownerType === "user") userRemoved += 1;
        if (res.schemaName && SANDBOX_SCHEMA_RE.test(res.schemaName)) {
          schemasDropped += 1;
        }
        if (res.dbUser && SANDBOX_MANAGED_USER_RE.test(res.dbUser)) {
          dbUsersDropped += 1;
        }
      }
    }

    if (expiredRows.length < batchSize) {
      hasMore = false;
      break;
    }

    if (batch === maxBatches - 1) {
      const [remaining] = await appPool.query<RowDataPacket[]>(
        `SELECT 1 FROM playgrounds
         WHERE status != 'provisioning'
           AND (
             (owner_type = 'guest' AND last_used_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY)
             OR (owner_type = 'user' AND last_used_at < UTC_TIMESTAMP(3) - INTERVAL 30 DAY)
           )
           AND schema_name REGEXP '^play_[0-9a-f]{12,32}$'
         LIMIT 1`
      );
      hasMore = remaining.length > 0;
    }
  }

  return {
    expiredRemoved,
    guestRemoved,
    userRemoved,
    schemasDropped,
    dbUsersDropped,
    hasMore,
  };
}
