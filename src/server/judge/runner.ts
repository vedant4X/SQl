import type { FieldPacket, PoolConnection } from "mysql2/promise";
import type { EventEmitter } from "node:events";
import { getRoPool, getJudgePool } from "@/server/db/pools";
import { env } from "@/server/env";
import { formatFriendlyMySqlError } from "./errors";
import { TabularData } from "./comparator";
import { extractPlanSummary, type ExplainPlanSummary } from "./explain";
import { validateStudentSql } from "./validator";

export interface ExecutionResult extends TabularData {
  rowCount: number;
  truncated: boolean;
  executionTimeMs: number;
}

export const MAX_ROW_LIMIT = 1000;
export const QUERY_TIMEOUT_MS = 5000;
export const MAX_RESULT_BYTES = 1024 * 1024; // 1 MB output cap
const MAX_CTE_RECURSION_DEPTH = 1000;

export function sanitizeCellValue(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (typeof val === "bigint") {
    const num = Number(val);
    return Number.isSafeInteger(num) ? num : val.toString();
  }
  if (Buffer.isBuffer(val)) {
    return val.toString("hex");
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  return val;
}

function estimateCellBytes(val: unknown): number {
  if (val === null || val === undefined) return 4;
  if (typeof val === "string") return Buffer.byteLength(val, "utf8");
  if (Buffer.isBuffer(val)) return val.length * 2;
  return 16;
}

interface StreamedQueryResult {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  truncated: boolean;
  abortedEarly: boolean;
}

function executeBoundedStreamQuery(
  conn: PoolConnection,
  sql: string,
  maxRows: number,
  maxBytes: number,
  timeoutMs: number
): Promise<StreamedQueryResult> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let columns: string[] = [];
    const rows: unknown[][] = [];
    let rowCount = 0;
    let totalBytes = 0;

    const rawConn = (conn as unknown as { connection: { query: (opts: unknown) => EventEmitter } }).connection;
    const queryEmitter = rawConn.query({ sql, rowsAsArray: true });

    const hardTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        conn.destroy();
      } catch {
        // ignore
      }
      reject({
        code: "TIMEOUT",
        message: "Query execution timeout: Your query exceeded the maximum allowed runtime.",
      });
    }, timeoutMs + 500);

    const finishResolve = (result: StreamedQueryResult) => {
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
      if (settled) return;
      if (!Array.isArray(rawRow)) return;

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

export async function runJudgeQuery(
  dataset: string,
  variant: "sample" | "hidden1" | "hidden2",
  sql: string
): Promise<ExecutionResult> {
  if (!/^[a-z0-9_]+$/i.test(dataset)) {
    throw { code: "INVALID_DATASET", message: "Invalid dataset identifier." };
  }
  if (!["sample", "hidden1", "hidden2"].includes(variant)) {
    throw { code: "INVALID_VARIANT", message: "Invalid dataset variant." };
  }

  try {
    validateStudentSql(sql, env.MAX_QUERY_LENGTH || 10000);
  } catch (err) {
    throw formatFriendlyMySqlError(err);
  }

  const timeoutMs = env.STATEMENT_TIMEOUT_MS || QUERY_TIMEOUT_MS;
  const maxRowLimit = env.MAX_ROW_LIMIT || MAX_ROW_LIMIT;
  const pool = variant === "sample" ? getRoPool() : getJudgePool();
  const conn = await pool.getConnection();
  let isDestroyed = false;
  const startTime = performance.now();

  try {
    const schema = `ds_${dataset}_${variant}`;
    await conn.query(`USE \`${schema}\``);
    await conn.query(
      "SET SESSION max_execution_time = ?, SESSION cte_max_recursion_depth = ?",
      [timeoutMs, MAX_CTE_RECURSION_DEPTH]
    );
    await conn.query(`START TRANSACTION READ ONLY`);

    const streamed = await executeBoundedStreamQuery(
      conn,
      sql,
      maxRowLimit,
      MAX_RESULT_BYTES,
      timeoutMs
    );

    if (streamed.abortedEarly) {
      isDestroyed = true;
    } else {
      await conn.query(`ROLLBACK`);
    }

    const executionTimeMs = Math.round(performance.now() - startTime);

    return {
      columns: streamed.columns,
      rows: streamed.rows,
      rowCount: streamed.rowCount,
      truncated: streamed.truncated,
      executionTimeMs,
    };
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      ((err as { code?: string }).code === "TIMEOUT" ||
        (err as { code?: string }).code === "RESULT_TOO_LARGE" ||
        (err as { errno?: number }).errno === 3024 ||
        (err as { errno?: number }).errno === 1317)
    ) {
      isDestroyed = true;
      try {
        conn.destroy();
      } catch {
        // ignore
      }
    } else {
      try {
        await conn.query(`ROLLBACK`);
      } catch {
        // ignore rollback failure
      }
    }

    throw formatFriendlyMySqlError(err);
  } finally {
    if (!isDestroyed) {
      try {
        conn.release();
      } catch {
        // already closed
      }
    }
  }
}

/**
 * Executes `EXPLAIN FORMAT=JSON` for a validated read-only student SQL query
 * against the specified dataset variant (used on `sample` for execution-plan grading).
 */
export async function runExplainQuery(
  dataset: string,
  variant: "sample" | "hidden1" | "hidden2",
  sql: string
): Promise<ExplainPlanSummary> {
  if (!/^[a-z0-9_]+$/i.test(dataset)) {
    throw { code: "INVALID_DATASET", message: "Invalid dataset identifier." };
  }
  if (!["sample", "hidden1", "hidden2"].includes(variant)) {
    throw { code: "INVALID_VARIANT", message: "Invalid dataset variant." };
  }

  try {
    validateStudentSql(sql, env.MAX_QUERY_LENGTH || 10000);
  } catch (err) {
    throw formatFriendlyMySqlError(err);
  }

  const timeoutMs = env.STATEMENT_TIMEOUT_MS || QUERY_TIMEOUT_MS;
  const pool = variant === "sample" ? getRoPool() : getJudgePool();
  const conn = await pool.getConnection();
  let isDestroyed = false;

  try {
    const schema = `ds_${dataset}_${variant}`;
    await conn.query(`USE \`${schema}\``);
    await conn.query(
      "SET SESSION max_execution_time = ?, SESSION cte_max_recursion_depth = ?",
      [timeoutMs, MAX_CTE_RECURSION_DEPTH]
    );
    await conn.query(`START TRANSACTION READ ONLY`);

    const streamed = await executeBoundedStreamQuery(
      conn,
      `EXPLAIN FORMAT=JSON ${sql}`,
      10,
      MAX_RESULT_BYTES,
      timeoutMs
    );

    if (streamed.abortedEarly) {
      isDestroyed = true;
    } else {
      await conn.query(`ROLLBACK`);
    }

    const rawJson = streamed.rows[0]?.[0];
    if (typeof rawJson !== "string") {
      throw { code: "EXPLAIN_ERROR", message: "Unable to read execution plan from MySQL." };
    }

    return extractPlanSummary(rawJson);
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      ((err as { code?: string }).code === "TIMEOUT" ||
        (err as { code?: string }).code === "RESULT_TOO_LARGE" ||
        (err as { errno?: number }).errno === 3024 ||
        (err as { errno?: number }).errno === 1317)
    ) {
      isDestroyed = true;
      try {
        conn.destroy();
      } catch {
        // ignore
      }
    } else {
      try {
        await conn.query(`ROLLBACK`);
      } catch {
        // ignore
      }
    }
    throw formatFriendlyMySqlError(err);
  } finally {
    if (!isDestroyed) {
      try {
        conn.release();
      } catch {
        // already closed
      }
    }
  }
}
