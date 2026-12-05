import fs from "node:fs";
import path from "node:path";

export function loadCliEnv() {
  for (const file of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(envPath)) continue;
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
