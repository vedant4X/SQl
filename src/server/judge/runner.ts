import { getRoPool } from "@/server/db/pools";
import { formatFriendlyMySqlError } from "./errors";
import { TabularData } from "./comparator";

export interface ExecutionResult extends TabularData {
  rowCount: number;
  truncated: boolean;
  executionTimeMs: number;
}

export const MAX_ROW_LIMIT = 1000;
export const QUERY_TIMEOUT_MS = 5000;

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
  if (!sql || !sql.trim()) {
    throw { code: "EMPTY_QUERY", message: "Query text cannot be empty." };
  }

  const pool = getRoPool();
  const conn = await pool.getConnection();
  let isDestroyed = false;
  const startTime = performance.now();

  try {
    const schema = `ds_${dataset}_${variant}`;
    await conn.query(`USE \`${schema}\``);
    await conn.query(`SET SESSION max_execution_time = ${QUERY_TIMEOUT_MS}`);
    await conn.query(`START TRANSACTION READ ONLY`);

    const [rawRows, rawFields] = await conn.query({
      sql,
      rowsAsArray: true,
    });

    await conn.query(`ROLLBACK`);

    const executionTimeMs = Math.round(performance.now() - startTime);
    const fields = (rawFields as { name: string }[]) || [];
    const columns = fields.map((f) => f.name);
    const allRows = Array.isArray(rawRows) ? (rawRows as unknown[][]) : [];

    const rowCount = allRows.length;
    const truncated = rowCount > MAX_ROW_LIMIT;
    const rows = truncated ? allRows.slice(0, MAX_ROW_LIMIT) : allRows;

    const sanitizedRows = rows.map((row) =>
      row.map((cell) => sanitizeCellValue(cell))
    );

    return {
      columns,
      rows: sanitizedRows,
      rowCount,
      truncated,
      executionTimeMs,
    };
  } catch (err: unknown) {
    try {
      await conn.query(`ROLLBACK`);
    } catch {
      // ignore rollback failure
    }

    const friendly = formatFriendlyMySqlError(err);
    const errno = (err as { errno?: number })?.errno;
    if (errno === 3024 || errno === 1317 || friendly.code === "TIMEOUT") {
      isDestroyed = true;
      conn.destroy();
    }

    throw friendly;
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
