/**
 * Maps MySQL error codes to friendly, pedagogical student messages (Section 8).
 * The only SQL-related text sent to the browser is this sanitized message.
 * Never expose raw server stack traces or internal connection details.
 */
export function formatFriendlyMySqlError(err: unknown): { code: string; message: string } {
  if (!err || typeof err !== "object") {
    return { code: "UNKNOWN_ERROR", message: "Your query could not run." };
  }

  const e = err as { errno?: number; code?: string; message?: string; sqlMessage?: string };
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

function cleanErrorMessage(prefix: string, raw: string): string {
  if (!raw) return prefix.trim();
  // Strip schema names like `ds_employeedb_sample`. to prevent leaking schema names
  const sanitized = raw.replace(/`ds_[a-zA-Z0-9_]+`\./gi, "");
  return sanitized;
}
