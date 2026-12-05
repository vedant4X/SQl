import { describe, it, expect } from "vitest";
import { validateStudentSql, SqlValidationError } from "@/server/judge/validator";

describe("SQL Query Validator (Security Guardrails)", () => {
  it("allows valid SELECT and WITH queries with table aliases, decimals, EXTRACT, and string literals", () => {
    expect(() =>
      validateStudentSql("SELECT d.department_id, d.name FROM departments d ORDER BY d.department_id;")
    ).not.toThrow();

    expect(() =>
      validateStudentSql(
        "WITH cte AS (SELECT employee_id, salary * 0.08 AS tax FROM salaries) SELECT * FROM cte WHERE tax > 100.00"
      )
    ).not.toThrow();

    expect(() =>
      validateStudentSql(
        "SELECT EXTRACT(YEAR FROM e.hire_date) AS yr, 'SLEEP(5) ds_employeedb_hidden1.foo' AS note FROM employees e"
      )
    ).not.toThrow();

    expect(() =>
      validateStudentSql("-- comment\nSELECT /* inline */ name FROM departments;")
    ).not.toThrow();
  });

  it("rejects hidden1/hidden2 and cross-dataset qualified schema references", () => {
    const attacks = [
      "SELECT * FROM ds_employeedb_hidden1.departments",
      "SELECT * FROM `ds_employeedb_hidden2`.`departments`",
      "SELECT * FROM ds_employeedb_hidden1 . departments",
      "SELECT * FROM departments d JOIN ds_banking_sample.banking_primary b ON 1=1",
      "SELECT * FROM departments, ds_employeedb_hidden1.employees",
      "SELECT * FROM (SELECT * FROM ds_employeedb_sample.departments) t",
      "WITH x AS (SELECT * FROM ds_employeedb_hidden1.departments) SELECT * FROM x",
    ];

    for (const sql of attacks) {
      expect(() => validateStudentSql(sql)).toThrow(SqlValidationError);
      try {
        validateStudentSql(sql);
      } catch (err) {
        expect((err as SqlValidationError).code).toBe("FORBIDDEN_QUERY");
      }
    }
  });

  it("rejects information_schema, mysql, performance_schema, sys, quro_app, and SHOW/USE/SET", () => {
    const attacks = [
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA",
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA LIKE 'ds_%'",
      "SELECT user FROM mysql.user",
      "SELECT * FROM performance_schema.events_statements_current",
      "SELECT * FROM sys.version",
      "SELECT * FROM quro_app.users",
      "SHOW DATABASES",
      "SHOW TABLES FROM ds_employeedb_hidden1",
      "USE ds_employeedb_hidden1",
      "SET SESSION max_execution_time = 999999",
    ];

    for (const sql of attacks) {
      expect(() => validateStudentSql(sql)).toThrow(SqlValidationError);
      try {
        validateStudentSql(sql);
      } catch (err) {
        expect((err as SqlValidationError).code).toBe("FORBIDDEN_QUERY");
      }
    }
  });

  it("rejects SLEEP, BENCHMARK, LOAD_FILE, locks, conditional comments, system vars, and multi-statements", () => {
    const attacks = [
      "SELECT SLEEP(5)",
      "SELECT /**/ SLEEP (5)",
      "SELECT BENCHMARK(50000000, SHA2('x', 256))",
      "SELECT LOAD_FILE('/etc/passwd')",
      "SELECT GET_LOCK('abc', 5)",
      "SELECT /*!50000 SLEEP(5) */",
      "SELECT @@datadir",
      "SELECT 1; SELECT 2",
      "SELECT * FROM departments INTO OUTFILE '/tmp/out.txt'",
      "SELECT * FROM departments FOR UPDATE",
    ];

    for (const sql of attacks) {
      expect(() => validateStudentSql(sql)).toThrow(SqlValidationError);
      try {
        validateStudentSql(sql);
      } catch (err) {
        expect((err as SqlValidationError).code).toBe("FORBIDDEN_QUERY");
      }
    }
  });

  it("returns SYNTAX_ERROR for typos like SELEKT while rejecting oversized queries", () => {
    expect(() => validateStudentSql("SELEKT * FROM departments")).toThrow(SqlValidationError);
    try {
      validateStudentSql("SELEKT * FROM departments");
    } catch (err) {
      expect((err as SqlValidationError).code).toBe("SYNTAX_ERROR");
    }

    const hugeSql = "SELECT " + "1+".repeat(6000) + "1";
    try {
      validateStudentSql(hugeSql, 10000);
      expect.unreachable("Should have thrown QUERY_TOO_LONG");
    } catch (err) {
      expect((err as SqlValidationError).code).toBe("QUERY_TOO_LONG");
    }
  });
});
