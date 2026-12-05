import { describe, it, expect } from "vitest";
import {
  splitPlaygroundStatements,
  validatePlaygroundStatement,
} from "@/server/playground/validator";
import {
  decryptSandboxSecret,
  encryptSandboxSecret,
} from "@/server/playground/crypto";

describe("Playground Crypto & SQL Validator", () => {
  it("encrypts and decrypts per-sandbox credentials with AES-256-GCM and rejects tampering", () => {
    const secret = "sUp3r_S3cr3t_SandBox_Pass!";
    const enc = encryptSandboxSecret(secret);
    expect(enc).not.toContain(secret);
    expect(decryptSandboxSecret(enc)).toBe(secret);

    const parts = enc.split(":");
    const tampered = `${parts[0]}:${parts[1]}:${"ff".repeat(parts[2].length / 2)}`;
    expect(() => decryptSandboxSecret(tampered)).toThrow();
  });

  it("splits multi-statement scripts cleanly without breaking on quoted semicolons or comments", () => {
    const sql = `
      -- Header comment; ignored
      CREATE TABLE t1 (id INT, note VARCHAR(50));
      INSERT INTO t1 VALUES (1, 'hello; world'); /* block; comment */
      SELECT * FROM t1;
    `;
    const stmts = splitPlaygroundStatements(sql, 10000, 20);
    expect(stmts).toHaveLength(3);
    expect(stmts[1]).toContain("'hello; world'");

    expect(() => splitPlaygroundStatements("SELECT 1;".repeat(21), 10000, 20)).toThrow(
      /Too many SQL statements/i
    );
    expect(() => splitPlaygroundStatements("/*!50000 SELECT 1 */", 10000, 20)).toThrow(
      /conditional comments/i
    );
  });

  it("allows valid DDL/DML and blocks cross-schema, privilege escalation, and dangerous operations", () => {
    const ownSchema = "play_1234567890abcdef";

    expect(validatePlaygroundStatement("CREATE TABLE items (id INT)", ownSchema).kind).toBe("ddl_create");
    expect(validatePlaygroundStatement("ALTER TABLE items ADD COLUMN c INT", ownSchema).kind).toBe("ddl_alter");
    expect(validatePlaygroundStatement("INSERT INTO items VALUES (1)", ownSchema).kind).toBe("dml_write");
    expect(validatePlaygroundStatement("UPDATE items SET id = 2", ownSchema).kind).toBe("dml_write");
    expect(validatePlaygroundStatement("DELETE FROM items", ownSchema).kind).toBe("dml_write");
    expect(validatePlaygroundStatement("DROP TABLE items", ownSchema).kind).toBe("ddl_drop");
    expect(validatePlaygroundStatement("SHOW TABLES", ownSchema).kind).toBe("read");
    expect(validatePlaygroundStatement("SELECT t.id FROM items t", ownSchema).kind).toBe("read");

    const blocked = [
      "SELECT * FROM play_fedcba0987654321.vault",
      "INSERT INTO play_fedcba0987654321.vault VALUES ('x')",
      "SELECT * FROM quro_app.users",
      "SELECT * FROM ds_employeedb_hidden1.departments",
      "SELECT * FROM information_schema.tables",
      "SELECT * FROM mysql.user",
      "SHOW TABLES FROM play_fedcba0987654321",
      "SHOW DATABASES",
      "USE quro_app",
      "GRANT ALL ON *.* TO 'x'@'%'",
      "CREATE USER 'evil'@'%' IDENTIFIED BY 'pw'",
      "CREATE DATABASE evil_db",
      "CREATE TRIGGER trg AFTER INSERT ON items FOR EACH ROW BEGIN END",
      "CREATE VIEW v AS SELECT * FROM quro_app.users",
      "CREATE PROCEDURE p() SELECT 1",
      "SELECT SLEEP(5)",
      "SELECT LOAD_FILE('/etc/passwd')",
      "SELECT @@datadir",
      "SELECT * FROM items INTO OUTFILE '/tmp/out.txt'",
      "CREATE TABLE t (id INT) DATA DIRECTORY = '/tmp'",
    ];

    for (const bad of blocked) {
      expect(() => validatePlaygroundStatement(bad, ownSchema), bad).toThrow();
    }
  });
});
