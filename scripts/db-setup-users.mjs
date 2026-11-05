import mysql from "mysql2/promise";
import fs from "node:fs";
import path from "node:path";

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx !== -1) {
        const k = trimmed.slice(0, eqIdx).trim();
        const v = trimmed.slice(eqIdx + 1).trim();
        if (!process.env[k]) {
          process.env[k] = v;
        }
      }
    }
  }
}

loadEnv();

async function setupUsers() {
  const host = process.env.MYSQL_HOST || "localhost";
  const port = parseInt(process.env.MYSQL_PORT || "3306", 10);
  const adminUser = process.env.MYSQL_ADMIN_USER || "root";
  const adminPassword = process.env.MYSQL_ADMIN_PASSWORD;

  const appDb = process.env.MYSQL_APP_DATABASE || "quro_app";
  const appUser = process.env.MYSQL_APP_USER || "quro_app_user";
  const appPassword = process.env.MYSQL_APP_PASSWORD;

  const roUser = process.env.MYSQL_RO_USER || "quro_ro_user";
  const roPassword = process.env.MYSQL_RO_PASSWORD;

  const rwUser = process.env.MYSQL_RW_USER || "quro_rw_user";
  const rwPassword = process.env.MYSQL_RW_PASSWORD;

  if (!adminPassword || !appPassword || !roPassword || !rwPassword) {
    console.error("Missing required database credentials in environment or .env.local.");
    process.exit(1);
  }

  console.log(`Connecting as admin ${adminUser}@${host}:${port}...`);
  const connection = await mysql.createConnection({
    host,
    port,
    user: adminUser,
    password: adminPassword,
    multipleStatements: true,
  });

  try {
    // 1. Ensure quro_app database exists
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${appDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;`
    );

    // 2. Setup MYSQL_APP_USER with full access to quro_app ONLY
    await connection.query(
      `CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?;`,
      [appUser, appPassword]
    );
    await connection.query(
      `ALTER USER ?@'%' IDENTIFIED BY ?;`,
      [appUser, appPassword]
    );
    await connection.query(
      `REVOKE ALL PRIVILEGES, GRANT OPTION FROM ?@'%';`,
      [appUser]
    );
    await connection.query(
      `GRANT ALL PRIVILEGES ON \`${appDb}\`.* TO ?@'%';`,
      [appUser]
    );

    // 3. Setup MYSQL_RO_USER with SELECT on ds\_% ONLY (No access to quro_app)
    await connection.query(
      `CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?;`,
      [roUser, roPassword]
    );
    await connection.query(
      `ALTER USER ?@'%' IDENTIFIED BY ?;`,
      [roUser, roPassword]
    );
    await connection.query(
      `REVOKE ALL PRIVILEGES, GRANT OPTION FROM ?@'%';`,
      [roUser]
    );
    // Escape the underscore in ds\_% so it is a literal prefix, not a single-char wildcard
    await connection.query(
      `GRANT SELECT ON \`ds\\_%\`.* TO ?@'%';`,
      [roUser]
    );

    // 4. Setup MYSQL_RW_USER with DDL & DML on play\_% ONLY
    await connection.query(
      `CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?;`,
      [rwUser, rwPassword]
    );
    await connection.query(
      `ALTER USER ?@'%' IDENTIFIED BY ?;`,
      [rwUser, rwPassword]
    );
    await connection.query(
      `REVOKE ALL PRIVILEGES, GRANT OPTION FROM ?@'%';`,
      [rwUser]
    );
    // Escape the underscore in play\_%
    await connection.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX ON \`play\\_%\`.* TO ?@'%';`,
      [rwUser]
    );

    await connection.query(`FLUSH PRIVILEGES;`);

    console.log("Database users and grants configured successfully.");
  } finally {
    await connection.end();
  }
}

setupUsers().catch((err) => {
  console.error("Error setting up database users:", err);
  process.exit(1);
});
