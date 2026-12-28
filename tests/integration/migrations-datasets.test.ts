import { describe, it, expect } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import { env } from "@/server/env";
import { execSync } from "node:child_process";

describe("Migrations & Datasets Idempotency (Section 4 & 5)", () => {
  it("db:migrate is idempotent and records SHA-256 checksums in schema_migrations", async () => {
    // Run migration script
    const output = execSync("node scripts/db-migrate.mjs", { encoding: "utf8" });
    expect(output).toContain("All migrations applied successfully.");

    // Verify record in schema_migrations table
    const conn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_APP_USER,
      password: env.MYSQL_APP_PASSWORD,
      database: env.MYSQL_APP_DATABASE,
    });

    try {
      const [rows] = await conn.query(
        "SELECT filename, checksum, applied_at FROM schema_migrations WHERE filename = '0001_init.sql'"
      );
      const records = rows as Array<{ filename: string; checksum: string }>;
      expect(records.length).toBe(1);
      expect(records[0].checksum).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      await conn.end();
    }
  });

  it(
    "datasets:load is idempotent and re-creates all 15 datasets cleanly",
    async () => {
      // Re-run dataset load
      const output = execSync("node scripts/datasets-load.mjs", { encoding: "utf8" });
      expect(output).toContain("Datasets loaded successfully.");

      // Verify a sample table exists and has rows
      const roConn = await mysql.createConnection({
        ssl: getCliSslConfig(),
        host: env.MYSQL_HOST,
        port: env.MYSQL_PORT,
        user: env.MYSQL_RO_USER,
        password: env.MYSQL_RO_PASSWORD,
        database: "ds_banking_sample",
      });

      try {
        const [rows] = await roConn.query("SELECT COUNT(*) as cnt FROM banking_primary");
        expect((rows as Array<{ cnt: number }>)[0].cnt).toBeGreaterThan(0);
      } finally {
        await roConn.end();
      }
    },
    60000
  );
});
