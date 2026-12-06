import mysql from "mysql2/promise";
import fs from "node:fs";
import path from "node:path";
import { getCliSslConfig, loadCliEnv } from "./lib/mysql-cli.mjs";

loadCliEnv();

async function loadDatasets() {
  const host = process.env.MYSQL_HOST || "localhost";
  const port = parseInt(process.env.MYSQL_PORT || "3306", 10);
  const user = process.env.MYSQL_ADMIN_USER || "root";
  const password = process.env.MYSQL_ADMIN_PASSWORD;

  if (!password) {
    console.error("Missing database password in environment.");
    process.exit(1);
  }

  const datasetsDir = path.resolve(process.cwd(), "datasets");
  if (!fs.existsSync(datasetsDir)) {
    console.log("No datasets directory found. Skipping dataset load in Phase 0.");
    return;
  }

  const entries = fs.readdirSync(datasetsDir, { withFileTypes: true });
  const datasetDirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);

  if (datasetDirs.length === 0) {
    console.log("No datasets found in datasets/ directory.");
    return;
  }

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: true,
    ssl: getCliSslConfig(),
  });

  const variants = ["sample", "hidden1", "hidden2"];
  const roUser = process.env.MYSQL_RO_USER;
  const judgeUser = process.env.MYSQL_JUDGE_USER;
  const sandboxMgrUser = process.env.MYSQL_SANDBOX_MGR_USER;

  try {
    const [prRows] = await connection.query("SHOW VARIABLES WHERE Variable_name = 'partial_revokes'");
    const partialRevokes = String(prRows[0]?.Value || "").toUpperCase() === "ON";

    for (const ds of datasetDirs) {
      const dir = path.join(datasetsDir, ds);
      const schemaFile = path.join(dir, "schema.sql");
      if (!fs.existsSync(schemaFile)) {
        console.warn(`Missing schema.sql for dataset ${ds}`);
        continue;
      }
      const schemaSql = fs.readFileSync(schemaFile, "utf8");

      for (const variant of variants) {
        const variantFile = path.join(dir, `${variant}.sql`);
        if (!fs.existsSync(variantFile)) {
          console.warn(`Missing ${variant}.sql for dataset ${ds}`);
          continue;
        }
        const dataSql = fs.readFileSync(variantFile, "utf8");
        const dbName = `ds_${ds}_${variant}`;

        console.log(`Recreating dataset schema: ${dbName}...`);
        await connection.query(`DROP DATABASE IF EXISTS \`${dbName}\`;`);
        await connection.query(
          `CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;`
        );
        await connection.query(`USE \`${dbName}\`;`);
        await connection.query(`SET FOREIGN_KEY_CHECKS = 0;`);
        await connection.query(schemaSql);
        await connection.query(dataSql);
        await connection.query(`SET FOREIGN_KEY_CHECKS = 1;`);

        if (partialRevokes) {
          if (variant === "sample" && roUser) {
            await connection.query(`GRANT SELECT ON \`${dbName}\`.* TO ?@'%'`, [roUser]).catch(() => {});
          }
          if (judgeUser) {
            await connection.query(`GRANT SELECT ON \`${dbName}\`.* TO ?@'%'`, [judgeUser]).catch(() => {});
          }
          if (sandboxMgrUser) {
            await connection
              .query(
                `REVOKE SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, CREATE TEMPORARY TABLES ON \`${dbName}\`.* FROM ?@'%'`,
                [sandboxMgrUser]
              )
              .catch(() => {});
          }
        }
      }
    }
    if (partialRevokes) {
      await connection.query("FLUSH PRIVILEGES");
    }
    console.log("Datasets loaded successfully.");
  } finally {
    await connection.end();
  }
}

loadDatasets().catch((err) => {
  console.error("Dataset loading failed:", err);
  process.exit(1);
});
