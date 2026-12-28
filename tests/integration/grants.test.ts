import { describe, it, expect, beforeAll } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import { env } from "@/server/env";

describe("Database Privilege Isolation (Section 4 Grants)", () => {
  let adminConnection: mysql.Connection;

  beforeAll(async () => {
    adminConnection = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_ADMIN_USER,
      password: env.MYSQL_ADMIN_PASSWORD,
    });
  });

  it("MYSQL_RO_USER: can SELECT from ds_% datasets", async () => {
    const roConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_RO_USER,
      password: env.MYSQL_RO_PASSWORD,
      database: "ds_employeedb_sample",
    });

    try {
      const [rows] = await roConn.query("SELECT COUNT(*) as cnt FROM employees");
      expect(Array.isArray(rows)).toBe(true);
      expect((rows as Array<{ cnt: number }>)[0].cnt).toBeGreaterThan(0);
    } finally {
      await roConn.end();
    }
  });

  it("MYSQL_RO_USER: SELECT from quro_app.users MUST FAIL with Access Denied", async () => {
    const roConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_RO_USER,
      password: env.MYSQL_RO_PASSWORD,
    });

    try {
      await expect(
        roConn.query("SELECT * FROM quro_app.users")
      ).rejects.toThrow(/access denied|command denied/i);
    } finally {
      await roConn.end();
    }
  });

  it("MYSQL_RO_USER: CANNOT read ds_*_hidden1/hidden2 or discover hidden schemas via information_schema", async () => {
    const roConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_RO_USER,
      password: env.MYSQL_RO_PASSWORD,
      database: "ds_employeedb_sample",
    });

    try {
      await expect(
        roConn.query("SELECT * FROM ds_employeedb_hidden1.departments")
      ).rejects.toThrow(/access denied|command denied/i);

      await expect(
        roConn.query("SELECT * FROM ds_employeedb_hidden2.departments")
      ).rejects.toThrow(/access denied|command denied/i);

      const [schemata] = await roConn.query(
        "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'ds_%hidden%'"
      );
      expect((schemata as unknown[]).length).toBe(0);

      const [tables] = await roConn.query(
        "SELECT TABLE_SCHEMA, TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA LIKE 'ds_%hidden%'"
      );
      expect((tables as unknown[]).length).toBe(0);
    } finally {
      await roConn.end();
    }
  });

  it("MYSQL_JUDGE_USER: can SELECT from hidden1/hidden2 but MUST FAIL on quro_app.users", async () => {
    if (!env.MYSQL_JUDGE_USER || !env.MYSQL_JUDGE_PASSWORD) return;

    const judgeConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_JUDGE_USER,
      password: env.MYSQL_JUDGE_PASSWORD,
    });

    try {
      const [rows] = await judgeConn.query("SELECT COUNT(*) as cnt FROM ds_employeedb_hidden1.departments");
      expect((rows as Array<{ cnt: number }>)[0].cnt).toBeGreaterThan(0);

      await expect(
        judgeConn.query("SELECT * FROM quro_app.users")
      ).rejects.toThrow(/access denied|command denied/i);
    } finally {
      await judgeConn.end();
    }
  });

  it("MYSQL_RO_USER: INSERT into ds_% table MUST FAIL with Access Denied", async () => {
    const roConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_RO_USER,
      password: env.MYSQL_RO_PASSWORD,
      database: "ds_employeedb_sample",
    });

    try {
      await expect(
        roConn.query("INSERT INTO departments (department_id, name) VALUES (999, 'HackerDept')")
      ).rejects.toThrow(/access denied|command denied/i);
    } finally {
      await roConn.end();
    }
  });

  it("MYSQL_RW_USER: SELECT from ds_% MUST FAIL with Access Denied", async () => {
    const rwConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_RW_USER,
      password: env.MYSQL_RW_PASSWORD,
    });

    try {
      await expect(
        rwConn.query("SELECT * FROM ds_employeedb_sample.employees")
      ).rejects.toThrow(/access denied|command denied/i);
    } finally {
      await rwConn.end();
    }
  });

  it("MYSQL_RW_USER: SELECT from quro_app MUST FAIL with Access Denied", async () => {
    const rwConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_RW_USER,
      password: env.MYSQL_RW_PASSWORD,
    });

    try {
      await expect(
        rwConn.query("SELECT * FROM quro_app.users")
      ).rejects.toThrow(/access denied|command denied/i);
    } finally {
      await rwConn.end();
    }
  });

  it("MYSQL_RW_USER: has full DDL & DML permissions inside play_% schemas", async () => {
    const testPlaySchema = "play_0123456789ab";

    // Setup scratch schema as admin for the test
    await adminConnection.query(`CREATE DATABASE IF NOT EXISTS \`${testPlaySchema}\`;`);

    const rwConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_RW_USER,
      password: env.MYSQL_RW_PASSWORD,
      database: testPlaySchema,
    });

    try {
      // Create table
      await rwConn.query(`
        CREATE TABLE scratch_items (
          id INT PRIMARY KEY,
          title VARCHAR(64)
        );
      `);

      // Insert item
      await rwConn.query("INSERT INTO scratch_items (id, title) VALUES (?, ?);", [1, "Test Play"]);

      // Select item
      const [rows] = await rwConn.query("SELECT title FROM scratch_items WHERE id = ?;", [1]);
      expect((rows as Array<{ title: string }>)[0].title).toBe("Test Play");

      // Update item
      await rwConn.query("UPDATE scratch_items SET title = ? WHERE id = ?;", ["Updated", 1]);

      // Delete item
      await rwConn.query("DELETE FROM scratch_items WHERE id = ?;", [1]);

      // Drop table
      await rwConn.query("DROP TABLE scratch_items;");
    } finally {
      await rwConn.end();
      await adminConnection.query(`DROP DATABASE IF EXISTS \`${testPlaySchema}\`;`);
      await adminConnection.end();
    }
  });
});
