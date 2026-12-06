import type { FieldPacket, Connection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { EventEmitter } from "node:events";
import { createSandboxConnection, formatUtcDateTime, getAppPool, getSandboxMgrPool } from "@/server/db";
import { env } from "@/server/env";
import { formatFriendlyMySqlError } from "@/server/judge/errors";
import { MAX_RESULT_BYTES, MAX_ROW_LIMIT, sanitizeCellValue } from "@/server/judge/runner";
import {
  getSandboxQuotas,
  killSandboxQuery,
  type ProvisionedSandbox,
} from "./provisioner";
import {
  splitPlaygroundStatements,
  validatePlaygroundStatement,
  type PlaygroundStatementKind,
} from "./validator";

export interface SandboxColumnMeta {
  name: string;
  type: string;
  nullable: boolean;
  key: string;
}

export interface SandboxTableMeta {
  name: string;
  columns: SandboxColumnMeta[];
}

export interface SandboxUsageSnapshot {
  tableCount: number;
  usedBytes: number;
  tables: SandboxTableMeta[];
}

export interface StatementOutcome {
  index: number;
  kind: PlaygroundStatementKind;
  affectedRows: number | null;
  rowCount: number;
  message: string;
}

export interface PlaygroundRunResult {
  statementResults: StatementOutcome[];
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  truncated: boolean;
  executionTimeMs: number;
  usage: SandboxUsageSnapshot;
}

const MAX_CTE_RECURSION_DEPTH = 1000;

function estimateCellBytes(val: unknown): number {
  if (val === null || val === undefined) return 4;
  if (typeof val === "string") return Buffer.byteLength(val, "utf8");
  if (Buffer.isBuffer(val)) return val.length * 2;
  return 16;
}

/**
 * Measures real InnoDB DATA_LENGTH + INDEX_LENGTH and column schema metadata for a sandbox schema.
 * Optionally runs ANALYZE TABLE via mgrPool after mutations so InnoDB persistent stats update immediately.
 */
export async function measureSandboxUsage(
  schemaName: string,
  refreshStats = false
): Promise<SandboxUsageSnapshot> {
  const mgrPool = getSandboxMgrPool();
  const conn = await mgrPool.getConnection();
  try {
    await conn.query("SET SESSION information_schema_stats_expiry = 0");

    if (refreshStats) {
      const [tblRows] = await conn.query<RowDataPacket[]>(
        `SELECT TABLE_NAME AS tableName
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`,
        [schemaName]
      );
      if (tblRows.length > 0) {
        const schemaEsc = schemaName.replace(/`/g, "``");
        const tableList = tblRows
          .map((t) => `\`${schemaEsc}\`.\`${String(t.tableName).replace(/`/g, "``")}\``)
          .join(", ");
        await conn.query(`ANALYZE TABLE ${tableList}`);
      }
    }

    const [usageRows] = await conn.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS tableCount,
         COALESCE(SUM(DATA_LENGTH + INDEX_LENGTH), 0) AS usedBytes
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`,
      [schemaName]
    );

    const [colRows] = await conn.query<RowDataPacket[]>(
      `SELECT
         TABLE_NAME AS tableName,
         COLUMN_NAME AS columnName,
         COLUMN_TYPE AS dataType,
         IS_NULLABLE AS isNullable,
         COLUMN_KEY AS columnKey
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [schemaName]
    );

    const tableMap = new Map<string, SandboxTableMeta>();
    for (const c of colRows) {
      const tableName = String(c.tableName);
      if (!tableMap.has(tableName)) {
        tableMap.set(tableName, { name: tableName, columns: [] });
      }
      tableMap.get(tableName)!.columns.push({
        name: String(c.columnName),
        type: String(c.dataType),
        nullable: c.isNullable === "YES",
        key: String(c.columnKey || ""),
      });
    }

    return {
      tableCount: Number(usageRows[0]?.tableCount || 0),
      usedBytes: Number(usageRows[0]?.usedBytes || 0),
      tables: Array.from(tableMap.values()),
    };
  } finally {
    conn.release();
  }
}

/**
 * Reads live InnoDB tablespace FILE_SIZE for a schema (updates immediately even before COMMIT).
 */
async function measureTablespaceAllocatedBytes(schemaName: string): Promise<number> {
  const mgrPool = getSandboxMgrPool();
  const escapedPrefix = `${schemaName.replace(/\\/g, "\\\\").replace(/_/g, "\\_").replace(/%/g, "\\%")}/%`;
  const [rows] = await mgrPool.query<RowDataPacket[]>(
    `SELECT COALESCE(SUM(FILE_SIZE), 0) AS totalBytes
     FROM information_schema.INNODB_TABLESPACES
     WHERE NAME LIKE ?`,
    [escapedPrefix]
  );
  return Number(rows[0]?.totalBytes || 0);
}

interface StreamedReadResult {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  truncated: boolean;
  abortedEarly: boolean;
}

function executeBoundedReadWithWatchdog(
  conn: Connection,
  threadId: number,
  dbUser: string,
  sameUserCreds: { dbPassword: string; schemaName: string },
  sql: string,
  maxRows: number,
  maxBytes: number,
  timeoutMs: number
): Promise<StreamedReadResult> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let columns: string[] = [];
    const rows: unknown[][] = [];
    let rowCount = 0;
    let totalBytes = 0;

    const rawConn = (conn as unknown as { connection: { query: (opts: unknown) => EventEmitter } })
      .connection;
    const queryEmitter = rawConn.query({ sql, rowsAsArray: true });

    const hardTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      void killSandboxQuery(threadId, dbUser, sameUserCreds);
      try {
        conn.destroy();
      } catch {
        // ignore
      }
      reject({
        code: "TIMEOUT",
        message: "Query execution timeout: Your query exceeded the maximum allowed runtime.",
      });
    }, timeoutMs);

    const finishResolve = (result: StreamedReadResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      resolve(result);
    };

    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      reject(err);
    };

    queryEmitter.on("fields", (fields: FieldPacket[] | undefined) => {
      if (Array.isArray(fields)) {
        columns = fields.map((f) => f.name);
      }
    });

    queryEmitter.on("result", (rawRow: unknown) => {
      if (settled || !Array.isArray(rawRow)) return;

      rowCount++;
      if (rowCount > maxRows) {
        try {
          conn.destroy();
        } catch {
          // ignore
        }
        finishResolve({
          columns,
          rows,
          rowCount: maxRows + 1,
          truncated: true,
          abortedEarly: true,
        });
        return;
      }

      const sanitizedRow = rawRow.map((cell) => {
        const sanitized = sanitizeCellValue(cell);
        totalBytes += estimateCellBytes(sanitized);
        return sanitized;
      });

      if (totalBytes > maxBytes) {
        try {
          conn.destroy();
        } catch {
          // ignore
        }
        finishReject({
          code: "RESULT_TOO_LARGE",
          message: "Query output exceeded the maximum allowed size (1 MB).",
        });
        return;
      }

      rows.push(sanitizedRow);
    });

    queryEmitter.on("error", (err: unknown) => {
      finishReject(err);
    });

    queryEmitter.on("end", () => {
      finishResolve({
        columns,
        rows,
        rowCount,
        truncated: false,
        abortedEarly: false,
      });
    });
  });
}

async function executeNonReadWithWatchdog(
  conn: Connection,
  threadId: number,
  dbUser: string,
  sameUserCreds: { dbPassword: string; schemaName: string },
  sql: string,
  timeoutMs: number
): Promise<{ affectedRows: number | null; destroyed: boolean }> {
  let timedOut = false;
  const watchdog = setTimeout(() => {
    timedOut = true;
    void killSandboxQuery(threadId, dbUser, sameUserCreds);
    try {
      conn.destroy();
    } catch {
      // ignore
    }
  }, timeoutMs);

  try {
    const [result] = await conn.query<ResultSetHeader | RowDataPacket[]>(sql);
    clearTimeout(watchdog);
    const affectedRows =
      result && !Array.isArray(result) && typeof result.affectedRows === "number"
        ? result.affectedRows
        : null;
    return { affectedRows, destroyed: false };
  } catch (err) {
    clearTimeout(watchdog);
    if (timedOut) {
      throw {
        code: "TIMEOUT",
        message: "Statement execution timeout: operation exceeded maximum allowed runtime.",
      };
    }
    throw err;
  }
}

/**
 * Runs one or more validated DDL/DML/SELECT statements sequentially inside the user's isolated
 * MySQL connection, enforcing timeouts (via KILL QUERY watchdog) and table/storage quotas.
 */
export async function executePlaygroundSql(
  sandbox: ProvisionedSandbox,
  sql: string
): Promise<PlaygroundRunResult> {
  const maxLength = env.MAX_QUERY_LENGTH || 10000;
  const maxStatements = env.PLAYGROUND_MAX_STATEMENTS || 20;
  const timeoutMs = env.PLAYGROUND_STATEMENT_TIMEOUT_MS || 5000;
  const maxRows = env.MAX_ROW_LIMIT || MAX_ROW_LIMIT;
  const quotas = getSandboxQuotas(sandbox.ownerType);

  let validated;
  try {
    const statements = splitPlaygroundStatements(sql, maxLength, maxStatements);
    validated = statements.map((s) => validatePlaygroundStatement(s, sandbox.schemaName));
  } catch (err) {
    throw formatFriendlyMySqlError(err);
  }

  let conn: Connection = await createSandboxConnection(
    sandbox.dbUser,
    sandbox.dbPassword,
    sandbox.schemaName
  );
  let connClosed = false;

  const ensureConnection = async (): Promise<{ connection: Connection; threadId: number }> => {
    if (connClosed) {
      conn = await createSandboxConnection(
        sandbox.dbUser,
        sandbox.dbPassword,
        sandbox.schemaName
      );
      connClosed = false;
      await configureSessionGuards(conn, timeoutMs);
    }
    const [idRows] = await conn.query<RowDataPacket[]>("SELECT CONNECTION_ID() AS id");
    const threadId = Number(idRows[0]?.id || conn.threadId || 0);
    return { connection: conn, threadId };
  };

  async function configureSessionGuards(c: Connection, ms: number) {
    await c.query("SET SESSION max_execution_time = ?", [ms]);
    await c.query("SET SESSION cte_max_recursion_depth = ?", [MAX_CTE_RECURSION_DEPTH]);
    await c.query("SET SESSION lock_wait_timeout = 3");
    await c.query("SET SESSION innodb_lock_wait_timeout = 3");
  }

  const startTime = performance.now();
  const statementResults: StatementOutcome[] = [];
  let lastColumns: string[] = [];
  let lastRows: unknown[][] = [];
  let lastRowCount = 0;
  let lastTruncated = false;

  let currentUsage: SandboxUsageSnapshot;

  try {
    currentUsage = await measureSandboxUsage(sandbox.schemaName);
    await configureSessionGuards(conn, timeoutMs);

    for (let idx = 0; idx < validated.length; idx++) {
      const item = validated[idx];

      if (item.kind === "ddl_create" || item.kind === "ddl_alter" || item.kind === "dml_write") {
        if (item.kind === "ddl_create" && currentUsage.tableCount >= quotas.maxTables) {
          throw {
            code: "TABLE_LIMIT_EXCEEDED",
            message: `Table limit reached (${quotas.maxTables} tables max). Drop an existing table or reset your sandbox.`,
          };
        }
        if (currentUsage.usedBytes >= quotas.maxBytes) {
          throw {
            code: "STORAGE_LIMIT_EXCEEDED",
            message:
              "Storage quota exceeded (" +
              Math.round(quotas.maxBytes / (1024 * 1024)) +
              " MB limit). Drop tables or remove rows to free space.",
          };
        }
      }

      const { connection, threadId } = await ensureConnection();

      if (item.kind === "read") {
        const readRes = await executeBoundedReadWithWatchdog(
          connection,
          threadId,
          sandbox.dbUser,
          { dbPassword: sandbox.dbPassword, schemaName: sandbox.schemaName },
          item.sql,
          maxRows,
          MAX_RESULT_BYTES,
          timeoutMs
        );
        if (readRes.abortedEarly) {
          connClosed = true;
        }
        lastColumns = readRes.columns;
        lastRows = readRes.rows;
        lastRowCount = readRes.rowCount;
        lastTruncated = readRes.truncated;
        statementResults.push({
          index: idx + 1,
          kind: item.kind,
          affectedRows: null,
          rowCount: readRes.rows.length,
          message: readRes.truncated
            ? `Returned first ${readRes.rows.length} rows (truncated).`
            : `Returned ${readRes.rows.length} rows.`,
        });
      } else if (item.kind === "dml_write") {
        const preAllocBytes = await measureTablespaceAllocatedBytes(sandbox.schemaName);
        await connection.query("START TRANSACTION");
        let committed = false;
        try {
          const writeRes = await executeNonReadWithWatchdog(
            connection,
            threadId,
            sandbox.dbUser,
            { dbPassword: sandbox.dbPassword, schemaName: sandbox.schemaName },
            item.sql,
            timeoutMs
          );
          const postAllocBytes = await measureTablespaceAllocatedBytes(sandbox.schemaName);
          if (
            postAllocBytes > preAllocBytes &&
            postAllocBytes > Math.floor(quotas.maxBytes * 1.5)
          ) {
            await connection.query("ROLLBACK");
            throw {
              code: "STORAGE_LIMIT_EXCEEDED",
              message: `Write aborted: storage usage would exceed your ${Math.round(quotas.maxBytes / (1024 * 1024))} MB quota.`,
            };
          }
          await connection.query("COMMIT");
          committed = true;
          currentUsage = await measureSandboxUsage(sandbox.schemaName, true);
          statementResults.push({
            index: idx + 1,
            kind: item.kind,
            affectedRows: writeRes.affectedRows,
            rowCount: 0,
            message: `${writeRes.affectedRows ?? 0} row(s) affected.`,
          });
        } catch (err) {
          if (!committed && !connClosed) {
            try {
              await connection.query("ROLLBACK");
            } catch {
              // connection may have been destroyed on timeout
              connClosed = true;
            }
          }
          throw err;
        }
      } else {
        const beforeTables = new Set(currentUsage.tables.map((t) => t.name));
        const ddlRes = await executeNonReadWithWatchdog(
          connection,
          threadId,
          sandbox.dbUser,
          { dbPassword: sandbox.dbPassword, schemaName: sandbox.schemaName },
          item.sql,
          timeoutMs
        );
        currentUsage = await measureSandboxUsage(sandbox.schemaName, true);

        // Guard against oversized CREATE TABLE ... AS SELECT exceeding quota
        if (
          item.kind === "ddl_create" &&
          currentUsage.usedBytes > Math.floor(quotas.maxBytes * 1.5)
        ) {
          const createdTables = currentUsage.tables
            .map((t) => t.name)
            .filter((n) => !beforeTables.has(n));
          for (const created of createdTables) {
            await connection.query(`DROP TABLE IF EXISTS \`${created.replace(/`/g, "``")}\``);
          }
          currentUsage = await measureSandboxUsage(sandbox.schemaName, true);
          throw {
            code: "STORAGE_LIMIT_EXCEEDED",
            message: `Operation aborted: table size exceeded your ${Math.round(quotas.maxBytes / (1024 * 1024))} MB storage limit.`,
          };
        }

        statementResults.push({
          index: idx + 1,
          kind: item.kind,
          affectedRows: ddlRes.affectedRows,
          rowCount: 0,
          message: "Statement executed.",
        });
      }
    }

    const appPool = getAppPool();
    await appPool.query(
      `UPDATE playgrounds
       SET storage_bytes_used = ?, table_count = ?, last_used_at = ?
       WHERE id = ?`,
      [currentUsage.usedBytes, currentUsage.tableCount, formatUtcDateTime(new Date()), sandbox.id]
    );

    return {
      statementResults,
      columns: lastColumns,
      rows: lastRows,
      rowCount: lastRowCount,
      truncated: lastTruncated,
      executionTimeMs: Math.round(performance.now() - startTime),
      usage: currentUsage,
    };
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      ((err as { code?: string }).code === "TIMEOUT" ||
        (err as { code?: string }).code === "RESULT_TOO_LARGE" ||
        (err as { errno?: number }).errno === 3024 ||
        (err as { errno?: number }).errno === 1317)
    ) {
      connClosed = true;
      try {
        conn.destroy();
      } catch {
        // ignore
      }
    }
    throw formatFriendlyMySqlError(err);
  } finally {
    if (!connClosed) {
      try {
        await conn.end();
      } catch {
        // ignore already closed
      }
    }
  }
}
