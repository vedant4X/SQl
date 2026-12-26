export interface PlanCheckOptions {
  /**
   * True forbids full table scans (`access_type === "ALL"`) on every table.
   * An array of table names forbids full table scans on those specific tables.
   */
  forbidFullTableScan?: boolean | string[];
  /**
   * Restricts `access_type` for specific tables (e.g. `{ orders: ["range", "ref", "eq_ref", "const"] }`).
   */
  allowedAccessTypes?: Record<string, string[]>;
  /**
   * Requires a table to use any index (`true`), a specific index name (`string`),
   * or one of several allowed index names (`string[]`).
   */
  requireIndexOn?: Record<string, boolean | string | string[]>;
  /**
   * Requires a covering index (`using_index === true`) on the specified tables.
   */
  requireCoveringIndexOn?: string[];
  /**
   * Forbids `Using filesort` (`ordering_operation.using_filesort === true`).
   */
  forbidFilesort?: boolean;
  /**
   * Forbids `Using temporary` (`using_temporary_table === true`).
   */
  forbidTemporaryTable?: boolean;
  /**
   * Caps total `rows_examined_per_scan` summed across all accessed tables in the plan.
   */
  maxRowsExamined?: number;
}

export interface ExplainTableAccess {
  tableName: string;
  accessType: string;
  key: string | null;
  possibleKeys: string[];
  usedKeyParts: string[];
  rowsExaminedPerScan: number;
  usingIndex: boolean;
  filtered: number | null;
}

export interface ExplainPlanSummary {
  tables: ExplainTableAccess[];
  hasFilesort: boolean;
  hasTemporaryTable: boolean;
  totalRowsExamined: number;
}

export interface PlanCheckFeedback {
  passed: boolean;
  failures: string[];
  summary: ExplainPlanSummary;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Recursively extracts table accesses, filesort, temporary table flags, and
 * rows examined from a MySQL 8.4 `EXPLAIN FORMAT=JSON` payload.
 */
export function extractPlanSummary(raw: unknown): ExplainPlanSummary {
  const parsed = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
  const tables: ExplainTableAccess[] = [];
  let hasFilesort = false;
  let hasTemporaryTable = false;

  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (!isRecord(node)) return;

    if (node.using_filesort === true) {
      hasFilesort = true;
    }
    if (node.using_temporary_table === true) {
      hasTemporaryTable = true;
    }

    if (isRecord(node.table)) {
      const tbl = node.table;
      if (tbl.using_temporary_table === true) {
        hasTemporaryTable = true;
      }
      if (typeof tbl.table_name === "string" && tbl.table_name.length > 0) {
        const rowsVal =
          typeof tbl.rows_examined_per_scan === "number"
            ? tbl.rows_examined_per_scan
            : typeof tbl.rows_produced_per_join === "number"
              ? tbl.rows_produced_per_join
              : 0;
        tables.push({
          tableName: tbl.table_name,
          accessType: typeof tbl.access_type === "string" ? tbl.access_type : "unknown",
          key: typeof tbl.key === "string" && tbl.key.length > 0 ? tbl.key : null,
          possibleKeys: Array.isArray(tbl.possible_keys)
            ? tbl.possible_keys.filter((k): k is string => typeof k === "string")
            : [],
          usedKeyParts: Array.isArray(tbl.used_key_parts)
            ? tbl.used_key_parts.filter((k): k is string => typeof k === "string")
            : [],
          rowsExaminedPerScan: Number.isFinite(rowsVal) ? rowsVal : 0,
          usingIndex: tbl.using_index === true,
          filtered: typeof tbl.filtered === "string" ? Number.parseFloat(tbl.filtered) : null,
        });
      }
    }

    for (const [key, value] of Object.entries(node)) {
      if (key === "table") {
        // Still traverse nested subqueries inside table nodes (e.g. attached_subqueries, materialized_from_subquery)
        if (isRecord(value)) {
          for (const [subKey, subVal] of Object.entries(value)) {
            if (
              subKey === "materialized_from_subquery" ||
              subKey === "attached_subqueries" ||
              subKey === "query_block"
            ) {
              walk(subVal);
            }
          }
        }
        continue;
      }
      if (value && typeof value === "object") {
        walk(value);
      }
    }
  };

  walk(parsed);

  const totalRowsExamined = tables.reduce((sum, t) => sum + t.rowsExaminedPerScan, 0);

  return {
    tables,
    hasFilesort,
    hasTemporaryTable,
    totalRowsExamined,
  };
}

/**
 * Evaluates a MySQL 8.4 EXPLAIN plan summary against a question's `PlanCheckOptions`.
 */
export function evaluatePlanCheck(
  summary: ExplainPlanSummary,
  rules: PlanCheckOptions
): PlanCheckFeedback {
  const failures: string[] = [];

  if (rules.forbidFullTableScan) {
    const targetTables = Array.isArray(rules.forbidFullTableScan)
      ? new Set(rules.forbidFullTableScan.map(normalizeName))
      : null;

    for (const t of summary.tables) {
      if (t.accessType.toUpperCase() === "ALL") {
        if (!targetTables || targetTables.has(normalizeName(t.tableName))) {
          failures.push(
            `Table '${t.tableName}' performed a full table scan (access_type: ALL); use an index-friendly predicate or join.`
          );
        }
      }
    }
  }

  if (rules.allowedAccessTypes) {
    for (const [tableName, allowed] of Object.entries(rules.allowedAccessTypes)) {
      const normalizedTable = normalizeName(tableName);
      const allowedSet = new Set(allowed.map((a) => a.toLowerCase()));
      const matches = summary.tables.filter((t) => normalizeName(t.tableName) === normalizedTable);
      for (const t of matches) {
        if (!allowedSet.has(t.accessType.toLowerCase())) {
          failures.push(
            `Table '${t.tableName}' used access_type '${t.accessType}', expected one of: ${allowed.join(", ")}.`
          );
        }
      }
    }
  }

  if (rules.requireIndexOn) {
    for (const [tableName, expectedKey] of Object.entries(rules.requireIndexOn)) {
      const normalizedTable = normalizeName(tableName);
      const matches = summary.tables.filter((t) => normalizeName(t.tableName) === normalizedTable);
      if (matches.length === 0) continue;

      if (expectedKey === true) {
        const hasAnyKey = matches.some((t) => t.key !== null);
        if (!hasAnyKey) {
          failures.push(`Table '${tableName}' did not use any index (key: null).`);
        }
      } else if (typeof expectedKey === "string") {
        const expectedNorm = normalizeName(expectedKey);
        const usedExpected = matches.some((t) => t.key && normalizeName(t.key) === expectedNorm);
        if (!usedExpected) {
          const actualKeys = matches.map((t) => t.key ?? "none").join(", ");
          failures.push(
            `Table '${tableName}' used index '${actualKeys}', expected '${expectedKey}'.`
          );
        }
      } else if (Array.isArray(expectedKey)) {
        const allowedKeys = new Set(expectedKey.map(normalizeName));
        const usedAllowed = matches.some((t) => t.key && allowedKeys.has(normalizeName(t.key)));
        if (!usedAllowed) {
          const actualKeys = matches.map((t) => t.key ?? "none").join(", ");
          failures.push(
            `Table '${tableName}' used index '${actualKeys}', expected one of: ${expectedKey.join(", ")}.`
          );
        }
      }
    }
  }

  if (rules.requireCoveringIndexOn && rules.requireCoveringIndexOn.length > 0) {
    for (const tableName of rules.requireCoveringIndexOn) {
      const normalizedTable = normalizeName(tableName);
      const matches = summary.tables.filter((t) => normalizeName(t.tableName) === normalizedTable);
      if (matches.length > 0 && !matches.some((t) => t.usingIndex)) {
        failures.push(
          `Table '${tableName}' did not use a covering index (Using index).`
        );
      }
    }
  }

  if (rules.forbidFilesort && summary.hasFilesort) {
    failures.push("Execution plan requires a filesort (Using filesort).");
  }

  if (rules.forbidTemporaryTable && summary.hasTemporaryTable) {
    failures.push("Execution plan creates a temporary table (Using temporary).");
  }

  if (
    typeof rules.maxRowsExamined === "number" &&
    summary.totalRowsExamined > rules.maxRowsExamined
  ) {
    failures.push(
      `Execution plan examines ${summary.totalRowsExamined} rows, exceeding the limit of ${rules.maxRowsExamined}.`
    );
  }

  return {
    passed: failures.length === 0,
    failures,
    summary,
  };
}
