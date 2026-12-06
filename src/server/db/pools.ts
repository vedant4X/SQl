import fs from "node:fs";
import mysql from "mysql2/promise";
import { env } from "@/server/env";

function resolveMysqlSslConfig(): mysql.SslOptions | undefined {
  if (!env.MYSQL_SSL) return undefined;
  const rawCa = env.MYSQL_SSL_CA?.trim();
  if (!rawCa) {
    return { rejectUnauthorized: true };
  }
  if (rawCa.includes("BEGIN CERTIFICATE")) {
    return { ca: rawCa.replace(/\\n/g, "\n"), rejectUnauthorized: true };
  }
  return { ca: fs.readFileSync(rawCa, "utf8"), rejectUnauthorized: true };
}

function resolvePoolConnectionLimit(): number {
  if (env.MYSQL_POOL_LIMIT) return env.MYSQL_POOL_LIMIT;
  return process.env.VERCEL === "1" ? 2 : 5;
}

// Pool options generator enforcing Section 4 security & serverless limits:
// - utf8mb4 charset and connection collation
// - timezone 'Z' (UTC)
// - multipleStatements false (strict single-statement execution)
// - bounded connectionLimit (2 per pool on Vercel serverless by default, 5 locally)
function createPoolConfig(
  user: string,
  password: string,
  database?: string
): mysql.PoolOptions {
  const limit = resolvePoolConnectionLimit();
  const isServerless = process.env.VERCEL === "1";
  return {
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user,
    password,
    database,
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: false,
    connectionLimit: limit,
    maxIdle: isServerless ? Math.min(limit, 1) : limit,
    idleTimeout: 30000,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    waitForConnections: true,
    queueLimit: 0,
    ssl: resolveMysqlSslConfig(),
  };
}

// Global cached pools to prevent multiple pool instances in serverless/dev
interface DbPools {
  appPool?: mysql.Pool;
  roPool?: mysql.Pool;
  judgePool?: mysql.Pool;
  rwPool?: mysql.Pool;
  sandboxMgrPool?: mysql.Pool;
}

const globalForDb = globalThis as unknown as { dbPools?: DbPools };
if (!globalForDb.dbPools) {
  globalForDb.dbPools = {};
}

/**
 * Primary Application Database Pool (quro_app)
 * Used ONLY by MYSQL_APP_USER for app models: users, sessions, submissions, etc.
 */
export function getAppPool(): mysql.Pool {
  if (!globalForDb.dbPools!.appPool) {
    globalForDb.dbPools!.appPool = mysql.createPool(
      createPoolConfig(
        env.MYSQL_APP_USER,
        env.MYSQL_APP_PASSWORD,
        env.MYSQL_APP_DATABASE
      )
    );
  }
  return globalForDb.dbPools!.appPool;
}

/**
 * Read-Only Sandbox Pool
 * Used ONLY by MYSQL_RO_USER for student queries against ds_%_sample schemas.
 * Has NO access to hidden1/hidden2 or quro_app.
 */
export function getRoPool(): mysql.Pool {
  if (!globalForDb.dbPools!.roPool) {
    globalForDb.dbPools!.roPool = mysql.createPool(
      createPoolConfig(env.MYSQL_RO_USER, env.MYSQL_RO_PASSWORD)
    );
  }
  return globalForDb.dbPools!.roPool;
}

/**
 * Judge Read-Only Pool
 * Used ONLY by MYSQL_JUDGE_USER (or MYSQL_RO_USER if judge credentials are unset)
 * for hidden1/hidden2 test evaluation. Has NO access to quro_app.
 */
export function getJudgePool(): mysql.Pool {
  if (!globalForDb.dbPools!.judgePool) {
    const user = env.MYSQL_JUDGE_USER || env.MYSQL_RO_USER;
    const password = env.MYSQL_JUDGE_PASSWORD || env.MYSQL_RO_PASSWORD;
    globalForDb.dbPools!.judgePool = mysql.createPool(
      createPoolConfig(user, password)
    );
  }
  return globalForDb.dbPools!.judgePool;
}

/**
 * Read-Write Playground Pool
 * Used ONLY by MYSQL_RW_USER for play_% scratch schemas.
 * Has NO access to ds_% or quro_app.
 */
export function getRwPool(): mysql.Pool {
  if (!globalForDb.dbPools!.rwPool) {
    globalForDb.dbPools!.rwPool = mysql.createPool(
      createPoolConfig(env.MYSQL_RW_USER, env.MYSQL_RW_PASSWORD)
    );
  }
  return globalForDb.dbPools!.rwPool;
}

/**
 * Scoped Sandbox Provisioner & Watchdog Pool.
 * Uses MYSQL_SANDBOX_MGR_USER/PASSWORD when configured, otherwise falls back to MYSQL_ADMIN_USER/PASSWORD.
 */
export function getSandboxMgrPool(): mysql.Pool {
  if (!globalForDb.dbPools!.sandboxMgrPool) {
    const user = env.MYSQL_SANDBOX_MGR_USER || env.MYSQL_ADMIN_USER;
    const password = env.MYSQL_SANDBOX_MGR_PASSWORD || env.MYSQL_ADMIN_PASSWORD;
    if (!user || !password) {
      throw new Error(
        "Missing MYSQL_SANDBOX_MGR_USER/PASSWORD (or MYSQL_ADMIN_USER/PASSWORD)"
      );
    }
    globalForDb.dbPools!.sandboxMgrPool = mysql.createPool(
      createPoolConfig(user, password)
    );
  }
  return globalForDb.dbPools!.sandboxMgrPool;
}

/**
 * Opens an isolated single-connection session authenticated directly as a sandbox's dedicated MySQL user.
 */
export async function createSandboxConnection(
  dbUser: string,
  dbPassword: string,
  schemaName: string
): Promise<mysql.Connection> {
  return mysql.createConnection({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: dbUser,
    password: dbPassword,
    database: schemaName,
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: false,
    connectTimeout: 10000,
    ssl: resolveMysqlSslConfig(),
  });
}
