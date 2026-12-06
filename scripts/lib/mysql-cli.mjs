import fs from "node:fs";
import path from "node:path";

export function loadCliEnv() {
  const files = process.env.ENV_FILE ? [process.env.ENV_FILE] : [".env.local", ".env"];
  for (const file of files) {
    const envPath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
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

export function getCliSslConfig() {
  if (String(process.env.MYSQL_SSL || "").toLowerCase() !== "true") {
    return undefined;
  }
  const rawCa = (process.env.MYSQL_SSL_CA || "").trim();
  if (!rawCa) {
    return { rejectUnauthorized: true };
  }
  if (rawCa.includes("BEGIN CERTIFICATE")) {
    return { ca: rawCa.replace(/\\n/g, "\n"), rejectUnauthorized: true };
  }
  return { ca: fs.readFileSync(rawCa, "utf8"), rejectUnauthorized: true };
}

/**
 * Revokes all privileges safely on both local MySQL (root) and managed hosts
 * (e.g. Aiven/RDS where REVOKE ALL PRIVILEGES fails due to restricted `mysql.*`).
 */
export async function revokeUserGrantsSafely(connection, username) {
  try {
    await connection.query("REVOKE ALL PRIVILEGES, GRANT OPTION FROM ?@'%'", [username]);
  } catch (err) {
    const code = err && typeof err === "object" ? err.code : "";
    if (code !== "ER_DB_ACCESS_DENIED" && code !== "ER_SPECIFIC_ACCESS_DENIED_ERROR") {
      throw err;
    }
    const [rows] = await connection.query("SHOW GRANTS FOR ?@'%'", [username]);
    for (const row of rows) {
      const grantSql = String(Object.values(row)[0] || "");
      const m = grantSql.match(/^GRANT\s+(.+?)\s+ON\s+(.+?)\s+TO\s+/i);
      if (!m) continue;
      let privs = m[1].trim();
      const target = m[2].trim();
      if (privs.toUpperCase() === "USAGE" && target === "*.*") continue;
      const hasGrantOpt = /\s+WITH\s+GRANT\s+OPTION$/i.test(grantSql);
      await connection.query(`REVOKE ${privs} ON ${target} FROM ?@'%'`, [username]);
      if (hasGrantOpt) {
        await connection.query(`REVOKE GRANT OPTION ON ${target} FROM ?@'%'`, [username]);
      }
    }
  }
}
