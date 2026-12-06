import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { parseEnv } from "@/server/env";
import { getAppPool } from "@/server/db/pools";

export const dynamic = "force-dynamic";

const EXPECTED_MIGRATIONS = [
  "0001_init.sql",
  "0002_playground_sandboxes.sql",
  "0003_admin_audit_logs.sql",
  "0004_perf_indexes_and_error_code.sql",
];

/**
 * Secret-free health check verifying env validity, DB reachability, TLS cipher,
 * MySQL >= 8.4, email configuration, and applied migrations.
 */
export async function GET() {
  const checks = {
    dbReachable: false,
    sslActive: false,
    mysqlVersionOk: false,
    emailConfigured: false,
    migrationsApplied: false,
  };

  let parsedEnv;
  try {
    parsedEnv = parseEnv(process.env);
    checks.emailConfigured =
      parsedEnv.EMAIL_FROM.trim().length > 0 &&
      (parsedEnv.NODE_ENV !== "production" ||
        (parsedEnv.EMAIL_PROVIDER === "resend" &&
          Boolean(parsedEnv.EMAIL_API_KEY && parsedEnv.EMAIL_API_KEY.trim().length > 0)));
  } catch {
    return NextResponse.json(
      { ok: false, checks },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const pool = getAppPool();
    await pool.query("SELECT 1");
    checks.dbReachable = true;

    const [sslRows] = await pool.query<RowDataPacket[]>("SHOW STATUS LIKE 'Ssl_cipher'");
    const cipher = String(sslRows[0]?.Value || "");
    checks.sslActive = parsedEnv.MYSQL_SSL ? cipher.length > 0 : true;

    const [verRows] = await pool.query<RowDataPacket[]>("SELECT VERSION() AS version");
    const verStr = String(verRows[0]?.version || "");
    const match = verStr.match(/^(\d+)\.(\d+)/);
    const major = match ? Number(match[1]) : 0;
    const minor = match ? Number(match[2]) : 0;
    checks.mysqlVersionOk = major > 8 || (major === 8 && minor >= 4);

    const [migRows] = await pool.query<RowDataPacket[]>(
      "SELECT filename FROM schema_migrations"
    );
    const applied = new Set(migRows.map((r) => String(r.filename)));
    checks.migrationsApplied = EXPECTED_MIGRATIONS.every((m) => applied.has(m));
  } catch {
    // Keep boolean flags fail-closed without exposing hostnames, credentials, or stack traces
  }

  const ok =
    checks.dbReachable &&
    checks.sslActive &&
    checks.mysqlVersionOk &&
    checks.emailConfigured &&
    checks.migrationsApplied;

  return NextResponse.json(
    { ok, checks },
    {
      status: ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
