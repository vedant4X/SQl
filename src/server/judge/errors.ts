import { SqlValidationError } from "./validator";

const PASSTHROUGH_ERROR_CODES = new Set([
  "EMPTY_QUERY",
  "QUERY_TOO_LONG",
  "FORBIDDEN_QUERY",
  "TOO_MANY_STATEMENTS",
  "RESULT_TOO_LARGE",
  "PERMISSION_DENIED",
  "RECURSION_LIMIT",
  "TIMEOUT",
  "INTERRUPTED",
  "INVALID_DATASET",
  "INVALID_VARIANT",
  "TABLE_LIMIT_EXCEEDED",
  "STORAGE_LIMIT_EXCEEDED",
  "RATE_LIMITED",
]);

/**
 * Maps MySQL error codes to friendly, pedagogical student messages (Section 8).
 * The only SQL-related text sent to the browser is this sanitized message.
 * Never expose raw server stack traces, hidden schema names, or internal connection details.
 */
export function formatFriendlyMySqlError(err: unknown): { code: string; message: string } {
  if (!err || typeof err !== "object") {
    return { code: "UNKNOWN_ERROR", message: "Your query could not run." };
  }

  if (err instanceof SqlValidationError) {
    return { code: err.code, message: err.message };
  }

  const e = err as { errno?: number; code?: string; message?: string; sqlMessage?: string };

  if (e.code && PASSTHROUGH_ERROR_CODES.has(e.code) && typeof e.message === "string") {
    return { code: e.code, message: scrubSensitiveIdentifiers(e.message) };
  }

  const errno = e.errno || 0;
  const rawMessage = e.sqlMessage || e.message || "";

  switch (errno) {
    case 1064:
      return {
        code: "SYNTAX_ERROR",
        message: cleanErrorMessage("MySQL syntax error: Please check your SQL syntax near ", rawMessage),
      };
    case 1054:
      return {
        code: "UNKNOWN_COLUMN",
        message: cleanErrorMessage("Unknown column: ", rawMessage),
      };
    case 1146:
      return {
        code: "UNKNOWN_TABLE",
        message: cleanErrorMessage("Unknown table: ", rawMessage),
      };
    case 1052:
      return {
        code: "AMBIGUOUS_COLUMN",
        message: cleanErrorMessage("Ambiguous column: ", rawMessage),
      };
    case 1055:
      return {
        code: "GROUP_BY_VIOLATION",
        message: "Expression is not in GROUP BY clause and contains non-aggregated column (only_full_group_by).",
      };
    case 1044:
    case 1142:
      return {
        code: "PERMISSION_DENIED",
        message: "Access denied: your query references a restricted table, schema, or operation.",
      };
    case 3636:
      return {
        code: "RECURSION_LIMIT",
        message: "Query aborted: recursive CTE exceeded the maximum recursion depth.",
      };
    case 3024:
      return {
        code: "TIMEOUT",
        message: "Query execution timeout: Your query exceeded the maximum allowed runtime.",
      };
    case 1317:
      return {
        code: "INTERRUPTED",
        message: "Query execution was interrupted.",
      };
    default:
      return {
        code: `MYSQL_${errno || "ERROR"}`,
        message: `Your query could not run (Error ${errno || e.code || "UNKNOWN"}).`,
      };
  }
}

function scrubSensitiveIdentifiers(text: string): string {
  return text
    .replace(/`?(?:ds|play)_[a-zA-Z0-9_]+`?\./gi, "")
    .replace(/`?(?:quro_app|information_schema|performance_schema|mysql|sys)`?\./gi, "")
    .replace(/\b(?:ds|play|qp)_[a-zA-Z0-9_]+\b/gi, "[restricted]")
    .replace(/\b(?:quro_app|information_schema|performance_schema)\b/gi, "[restricted]")
    .replace(/'[^']*'\s*@\s*'[^']*'/g, "[redacted]");
}

function cleanErrorMessage(prefix: string, raw: string): string {
  if (!raw) return prefix.trim();
  return scrubSensitiveIdentifiers(raw);
}
