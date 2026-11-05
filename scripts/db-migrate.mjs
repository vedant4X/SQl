import mysql from "mysql2/promise";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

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

async function runMigrations() {
  const host = process.env.MYSQL_HOST || "localhost";
  const port = parseInt(process.env.MYSQL_PORT || "3306", 10);
  const user = process.env.MYSQL_ADMIN_USER || "root";
  const password = process.env.MYSQL_ADMIN_PASSWORD;
  const database = process.env.MYSQL_APP_DATABASE || "quro_app";

  if (!password) {
    console.error("Missing database password in environment.");
    process.exit(1);
  }

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: true,
  });

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(191) NOT NULL UNIQUE,
        checksum CHAR(64) NOT NULL,
        applied_at DATETIME(3) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
    `);

    const migrationsDir = path.resolve(process.cwd(), "migrations");
    if (!fs.existsSync(migrationsDir)) {
      console.log("No migrations directory found. Skipping.");
      return;
    }

    const files = fs.readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    const [rows] = await connection.query(`SELECT filename, checksum FROM schema_migrations`);
    const appliedMap = new Map(rows.map((r) => [r.filename, r.checksum]));

    for (const file of files) {
      const filePath = path.join(migrationsDir, file);
      const sqlContent = fs.readFileSync(filePath, "utf8");
      const checksum = crypto.createHash("sha256").update(sqlContent).digest("hex");

      if (appliedMap.has(file)) {
        const prevChecksum = appliedMap.get(file);
        if (prevChecksum !== checksum) {
          throw new Error(
            `Migration checksum mismatch for ${file}. Recorded: ${prevChecksum}, Current: ${checksum}. Migrations are immutable.`
          );
        }
        continue;
      }

      console.log(`Applying migration: ${file}...`);
      await connection.beginTransaction();
      try {
        await connection.query(sqlContent);
        await connection.query(
          `INSERT INTO schema_migrations (filename, checksum, applied_at) VALUES (?, ?, UTC_TIMESTAMP(3))`,
          [file, checksum]
        );
        await connection.commit();
        console.log(`Applied migration: ${file}`);
      } catch (err) {
        await connection.rollback();
        throw new Error(`Failed to apply migration ${file}: ${err.message}`);
      }
    }

    console.log("All migrations applied successfully.");
  } finally {
    await connection.end();
  }
}

runMigrations().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
