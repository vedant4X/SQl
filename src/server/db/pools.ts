import mysql from "mysql2/promise";
import { env } from "@/server/env";

// Pool options generator enforcing Section 4 security rules:
// - utf8mb4 charset and connection collation
// - timezone 'Z' (UTC)
// - multipleStatements false (strict single-statement execution)
// - connectionLimit 5 per pool
function createPoolConfig(
  user: string,
  password: string,
  database?: string
): mysql.PoolOptions {
  return {
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user,
    password,
    database,
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: false,
    connectionLimit: 5,
    waitForConnections: true,
    queueLimit: 0,
    ssl: env.MYSQL_SSL ? { rejectUnauthorized: true } : undefined,
  };
}

// Global cached pools to prevent multiple pool instances in serverless/dev
interface DbPools {
  appPool?: mysql.Pool;
  roPool?: mysql.Pool;
  rwPool?: mysql.Pool;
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
 * Used ONLY by MYSQL_RO_USER for student queries against ds_% schemas.
 * Has NO access to quro_app.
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
