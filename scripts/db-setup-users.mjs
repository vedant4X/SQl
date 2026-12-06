import mysql from "mysql2/promise";
import { getCliSslConfig, loadCliEnv, revokeUserGrantsSafely } from "./lib/mysql-cli.mjs";

loadCliEnv();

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

  const judgeUser = process.env.MYSQL_JUDGE_USER || "quro_judge_user";
  const judgePassword = process.env.MYSQL_JUDGE_PASSWORD;

  const rwUser = process.env.MYSQL_RW_USER || "quro_rw_user";
  const rwPassword = process.env.MYSQL_RW_PASSWORD;

  if (!adminPassword || !appPassword || !roPassword || !judgePassword || !rwPassword) {
    console.error("Missing required database credentials in environment or .env.local.");
    process.exit(1);
  }

  console.log(`Connecting as admin ${adminUser}@${host}:${port}...`);
  const connection = await mysql.createConnection({
    host,
    port,
    user: adminUser,
    password: adminPassword,
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: true,
    ssl: getCliSslConfig(),
  });

  try {
    const [prRows] = await connection.query("SHOW VARIABLES WHERE Variable_name = 'partial_revokes'");
    const partialRevokes = String(prRows[0]?.Value || "").toUpperCase() === "ON";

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
    await revokeUserGrantsSafely(connection, appUser);
    await connection.query(
      `GRANT ALL PRIVILEGES ON \`${appDb}\`.* TO ?@'%';`,
      [appUser]
    );

    // 3. Setup MYSQL_RO_USER with SELECT on ds_*_sample ONLY (No access to hidden1, hidden2, or quro_app)
    await connection.query(
      `CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?;`,
      [roUser, roPassword]
    );
    await connection.query(
      `ALTER USER ?@'%' IDENTIFIED BY ?;`,
      [roUser, roPassword]
    );
    await revokeUserGrantsSafely(connection, roUser);

    // 3b. Setup MYSQL_JUDGE_USER with SELECT on ds_*_sample, _hidden1, _hidden2 (No access to quro_app)
    await connection.query(
      `CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?;`,
      [judgeUser, judgePassword]
    );
    await connection.query(
      `ALTER USER ?@'%' IDENTIFIED BY ?;`,
      [judgeUser, judgePassword]
    );
    await revokeUserGrantsSafely(connection, judgeUser);

    if (partialRevokes) {
      // With partial_revokes=ON (e.g. Aiven MySQL 8.4), MySQL treats '_' and '%' in GRANT schema names literally.
      const [sampleSchemas] = await connection.query(
        "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'ds\\_%\\_sample'"
      );
      for (const s of sampleSchemas) {
        const schema = String(s.SCHEMA_NAME).replace(/`/g, "``");
        await connection.query(`GRANT SELECT ON \`${schema}\`.* TO ?@'%'`, [roUser]);
        await connection.query(`GRANT SELECT ON \`${schema}\`.* TO ?@'%'`, [judgeUser]);
      }
      const [hiddenSchemas] = await connection.query(
        "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'ds\\_%\\_hidden1' OR SCHEMA_NAME LIKE 'ds\\_%\\_hidden2'"
      );
      for (const s of hiddenSchemas) {
        const schema = String(s.SCHEMA_NAME).replace(/`/g, "``");
        await connection.query(`GRANT SELECT ON \`${schema}\`.* TO ?@'%'`, [judgeUser]);
      }
    } else {
      await connection.query(
        `GRANT SELECT ON \`ds\\_%\\_sample\`.* TO ?@'%';`,
        [roUser]
      );
      await connection.query(
        `GRANT SELECT ON \`ds\\_%\\_sample\`.* TO ?@'%';`,
        [judgeUser]
      );
      await connection.query(
        `GRANT SELECT ON \`ds\\_%\\_hidden1\`.* TO ?@'%';`,
        [judgeUser]
      );
      await connection.query(
        `GRANT SELECT ON \`ds\\_%\\_hidden2\`.* TO ?@'%';`,
        [judgeUser]
      );
    }

    // 4. Setup MYSQL_RW_USER with DDL & DML on play_* ONLY
    await connection.query(
      `CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?;`,
      [rwUser, rwPassword]
    );
    await connection.query(
      `ALTER USER ?@'%' IDENTIFIED BY ?;`,
      [rwUser, rwPassword]
    );
    await revokeUserGrantsSafely(connection, rwUser);
    if (!partialRevokes) {
      // Escape the underscore in play\_%
      await connection.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX ON \`play\\_%\`.* TO ?@'%';`,
        [rwUser]
      );
    }

    // 5. Optional scoped sandbox manager account for creating/dropping qp_% users and killing timed-out sandbox queries
    const sandboxMgrUser = process.env.MYSQL_SANDBOX_MGR_USER;
    const sandboxMgrPassword = process.env.MYSQL_SANDBOX_MGR_PASSWORD;
    if (sandboxMgrUser && sandboxMgrPassword) {
      await connection.query(
        `CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?;`,
        [sandboxMgrUser, sandboxMgrPassword]
      );
      await connection.query(
        `ALTER USER ?@'%' IDENTIFIED BY ?;`,
        [sandboxMgrUser, sandboxMgrPassword]
      );
      await revokeUserGrantsSafely(connection, sandboxMgrUser);
      if (partialRevokes) {
        try {
          await connection.query(
            `GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, CREATE TEMPORARY TABLES, CREATE USER, PROCESS, CONNECTION_ADMIN ON *.* TO ?@'%' WITH GRANT OPTION;`,
            [sandboxMgrUser]
          );
        } catch (err) {
          const code = err && typeof err === "object" ? err.code : "";
          if (code === "ER_SPECIFIC_ACCESS_DENIED_ERROR") {
            console.warn(
              "Host does not allow granting CONNECTION_ADMIN; granting CREATE USER, PROCESS instead (same-user KILL QUERY fallback active)."
            );
            await connection.query(
              `GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, CREATE TEMPORARY TABLES, CREATE USER, PROCESS ON *.* TO ?@'%' WITH GRANT OPTION;`,
              [sandboxMgrUser]
            );
          } else {
            throw err;
          }
        }
        // Explicitly revoke non-playground schemas via MySQL 8.4 partial revokes
        const [nonPlaySchemas] = await connection.query(
          "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME NOT IN ('information_schema', 'performance_schema') AND SCHEMA_NAME NOT LIKE 'play\\_%'"
        );
        for (const row of nonPlaySchemas) {
          const schema = String(row.SCHEMA_NAME);
          try {
            await connection.query(
              `REVOKE SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, CREATE TEMPORARY TABLES ON \`${schema.replace(/`/g, "``")}\`.* FROM ?@'%'`,
              [sandboxMgrUser]
            );
          } catch {
            // Host-restricted schemas like mysql/sys/metrics_user_telegraf are already revoked at host level
          }
        }
      } else {
        try {
          await connection.query(
            `GRANT CREATE USER, PROCESS, CONNECTION_ADMIN ON *.* TO ?@'%';`,
            [sandboxMgrUser]
          );
        } catch (err) {
          const code = err && typeof err === "object" ? err.code : "";
          if (code === "ER_SPECIFIC_ACCESS_DENIED_ERROR") {
            console.warn(
              "Host does not allow granting CONNECTION_ADMIN; granting CREATE USER, PROCESS instead (same-user KILL QUERY fallback active)."
            );
            await connection.query(
              `GRANT CREATE USER, PROCESS ON *.* TO ?@'%';`,
              [sandboxMgrUser]
            );
          } else {
            throw err;
          }
        }
        await connection.query(
          `GRANT ALL PRIVILEGES ON \`play\\_%\`.* TO ?@'%' WITH GRANT OPTION;`,
          [sandboxMgrUser]
        );
      }
    }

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
