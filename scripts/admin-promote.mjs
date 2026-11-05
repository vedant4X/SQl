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

async function promoteAdmin() {
  const emailArg = process.argv[2];
  if (!emailArg) {
    console.error("Usage: npm run admin:promote -- <email>");
    process.exit(1);
  }

  const normalizedEmail = emailArg.trim().toLowerCase();

  const host = process.env.MYSQL_HOST || "localhost";
  const port = parseInt(process.env.MYSQL_PORT || "3306", 10);
  const user = process.env.MYSQL_ADMIN_USER || "root";
  const password = process.env.MYSQL_ADMIN_PASSWORD;
  const database = process.env.MYSQL_APP_DATABASE || "quro_app";

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    charset: "utf8mb4",
    timezone: "Z",
  });

  try {
    const [result] = await connection.query(
      `UPDATE users SET role = 'admin', updated_at = UTC_TIMESTAMP(3) WHERE email_normalized = ?`,
      [normalizedEmail]
    );

    if (result.affectedRows === 0) {
      console.error(`User not found with email: ${emailArg}`);
      process.exit(1);
    }

    console.log(`Successfully promoted ${emailArg} to admin.`);
  } finally {
    await connection.end();
  }
}

promoteAdmin().catch((err) => {
  console.error("Failed to promote user:", err);
  process.exit(1);
});
