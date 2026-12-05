import mysql from "mysql2/promise";
import { getCliSslConfig, loadCliEnv } from "./lib/mysql-cli.mjs";

loadCliEnv();

async function expectRejected(fn, label) {
  let blocked = false;
  try {
    await fn();
  } catch {
    blocked = true;
  }
  if (!blocked) {
    throw new Error(`Privilege isolation check failed: ${label} was allowed.`);
  }
}

async function checkHostReadiness() {
  const host = process.env.MYSQL_HOST || "localhost";
  const port = parseInt(process.env.MYSQL_PORT || "3306", 10);
  const ssl = getCliSslConfig();
  const requireSsl = String(process.env.MYSQL_SSL || "").toLowerCase() === "true";
  const adminUser = process.env.MYSQL_ADMIN_USER || "root";
  const adminPassword = process.env.MYSQL_ADMIN_PASSWORD;
  const appDb = process.env.MYSQL_APP_DATABASE || "quro_app";

  if (!adminPassword) {
    console.error("Missing MYSQL_ADMIN_PASSWORD in environment.");
    process.exit(1);
  }

  const adminConn = await mysql.createConnection({
    host,
    port,
    user: adminUser,
    password: adminPassword,
    charset: "utf8mb4",
    timezone: "Z",
    connectTimeout: 10000,
    ssl,
  });

  try {
    const [verRows] = await adminConn.query("SELECT VERSION() AS version");
    const version = String(verRows[0]?.version || "");
    const [sslRows] = await adminConn.query("SHOW STATUS LIKE 'Ssl_cipher'");
    const sslCipher = String(sslRows[0]?.Value || "");

    const [maxConnRows] = await adminConn.query("SHOW VARIABLES LIKE 'max_connections'");
    const maxConnections = Number(maxConnRows[0]?.Value || 0);
    const [threadRows] = await adminConn.query("SHOW STATUS LIKE 'Threads_connected'");
    const threadsConnected = Number(threadRows[0]?.Value || 0);

    console.log(`Host: ${host}:${port}`);
    console.log(`MySQL version: ${version}`);
    console.log(`SSL required: ${requireSsl} | Active cipher: ${sslCipher || "none"}`);
    console.log(`Connections: ${threadsConnected} / ${maxConnections} max_connections`);

    const match = version.match(/^(\d+)\.(\d+)/);
    const major = match ? Number(match[1]) : 0;
    const minor = match ? Number(match[2]) : 0;
    if (major < 8 || (major === 8 && minor < 4)) {
      throw new Error(`MySQL 8.4+ required, found ${version}`);
    }
    if (requireSsl && !sslCipher) {
      throw new Error("MYSQL_SSL=true requested, but MySQL connection negotiated no SSL cipher.");
    }
    if (maxConnections < 30) {
      console.warn(`Warning: max_connections=${maxConnections} is low for multi-pool serverless scaling.`);
    }

    const [appTables] = await adminConn.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'",
      [appDb]
    );
    const tableNames = new Set(appTables.map((r) => String(r.TABLE_NAME)));
    for (const reqTable of ["users", "sessions", "email_otps", "rate_limits", "playgrounds", "admin_audit_logs"]) {
      if (!tableNames.has(reqTable)) {
        throw new Error(`Missing table ${reqTable} in ${appDb}. Run npm run db:migrate.`);
      }
    }
    console.log(`App schema '${appDb}': ${tableNames.size} tables verified.`);

    const [dsSchemas] = await adminConn.query(
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'ds\\_%'"
    );
    console.log(`Dataset schemas present: ${dsSchemas.length}`);

    const roleChecks = [
      {
        label: "MYSQL_APP_USER",
        user: process.env.MYSQL_APP_USER,
        password: process.env.MYSQL_APP_PASSWORD,
        verify: async (conn) => {
          await conn.query("SELECT 1 FROM users LIMIT 1");
          await expectRejected(
            () => conn.query("SELECT 1 FROM ds_employeedb_hidden1.employees LIMIT 1"),
            "MYSQL_APP_USER reading hidden dataset"
          );
        },
      },
      {
        label: "MYSQL_RO_USER",
        user: process.env.MYSQL_RO_USER,
        password: process.env.MYSQL_RO_PASSWORD,
        verify: async (conn) => {
          await conn.query("SELECT 1 FROM ds_employeedb_sample.departments LIMIT 1");
          await expectRejected(
            () => conn.query("SELECT 1 FROM ds_employeedb_hidden1.departments LIMIT 1"),
            "MYSQL_RO_USER reading hidden1"
          );
          await expectRejected(
            () => conn.query(`SELECT 1 FROM \`${appDb}\`.users LIMIT 1`),
            "MYSQL_RO_USER reading app users"
          );
        },
      },
      {
        label: "MYSQL_JUDGE_USER",
        user: process.env.MYSQL_JUDGE_USER,
        password: process.env.MYSQL_JUDGE_PASSWORD,
        verify: async (conn) => {
          await conn.query("SELECT 1 FROM ds_employeedb_hidden1.departments LIMIT 1");
          await expectRejected(
            () => conn.query(`SELECT 1 FROM \`${appDb}\`.users LIMIT 1`),
            "MYSQL_JUDGE_USER reading app users"
          );
        },
      },
      {
        label: "MYSQL_RW_USER",
        user: process.env.MYSQL_RW_USER,
        password: process.env.MYSQL_RW_PASSWORD,
        verify: async (conn) => {
          await expectRejected(
            () => conn.query("SELECT 1 FROM ds_employeedb_sample.departments LIMIT 1"),
            "MYSQL_RW_USER reading dataset"
          );
          await expectRejected(
            () => conn.query(`SELECT 1 FROM \`${appDb}\`.users LIMIT 1`),
            "MYSQL_RW_USER reading app users"
          );
        },
      },
    ];

    for (const rc of roleChecks) {
      if (!rc.user || !rc.password) {
        console.log(`Skipping ${rc.label}: credentials not configured.`);
        continue;
      }
      const roleConn = await mysql.createConnection({
        host,
        port,
        user: rc.user,
        password: rc.password,
        database: rc.label === "MYSQL_APP_USER" ? appDb : undefined,
        charset: "utf8mb4",
        timezone: "Z",
        connectTimeout: 10000,
        ssl,
      });
      try {
        await rc.verify(roleConn);
        console.log(`Role check PASSED: ${rc.label} (${rc.user})`);
      } finally {
        await roleConn.end();
      }
    }
  } finally {
    await adminConn.end();
  }
}

checkHostReadiness().catch((err) => {
  console.error("Database readiness check failed:", err.message);
  process.exit(1);
});
