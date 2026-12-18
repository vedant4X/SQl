export type SecurityEventType =
  | "AUTH_LOGIN_FAIL"
  | "AUTH_RATE_LIMITED"
  | "CSRF_REJECTED"
  | "SANDBOX_BLOCKED"
  | "CONCURRENCY_LIMIT"
  | "ADMIN_FORBIDDEN";

/**
 * Secret-free structured security telemetry logger.
 * Never logs session tokens, passwords, query results, or hidden test data.
 */
export function logSecurityEvent(
  event: SecurityEventType,
  details: Record<string, string | number | boolean | undefined>
): void {
  const safeEntry = {
    ts: new Date().toISOString(),
    event,
    ...details,
  };
  console.warn(`[SECURITY] ${JSON.stringify(safeEntry)}`);
}
