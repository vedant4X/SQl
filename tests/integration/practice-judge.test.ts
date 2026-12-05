import { describe, it, expect } from "vitest";
import { runJudgeQuery } from "@/server/judge/runner";
import { judgeSubmission } from "@/server/judge/judge";
import { getQuestion } from "@/server/curriculum/catalog";

describe("Practice Judge Engine (Section 8)", () => {
  it("runJudgeQuery: successfully executes valid SELECT query on sample variant", async () => {
    const result = await runJudgeQuery(
      "employeedb",
      "sample",
      "SELECT department_id, name FROM departments ORDER BY department_id ASC"
    );

    expect(result.columns).toEqual(["department_id", "name"]);
    expect(result.rowCount).toBeGreaterThan(0);
    expect(result.truncated).toBe(false);
    expect(result.executionTimeMs).toBeGreaterThanOrEqual(0);
  });

  it("runJudgeQuery: produces friendly error on SQL syntax error", async () => {
    await expect(
      runJudgeQuery("employeedb", "sample", "SELEC department_id FROM departments")
    ).rejects.toMatchObject({
      code: "SYNTAX_ERROR",
    });
  });

  it("runJudgeQuery: produces friendly error on unknown table", async () => {
    await expect(
      runJudgeQuery("employeedb", "sample", "SELECT * FROM nonexistent_table_xyz")
    ).rejects.toMatchObject({
      code: "UNKNOWN_TABLE",
    });
  });

  it("runJudgeQuery: denies write queries via read-only transaction & quro_ro_user grants", async () => {
    await expect(
      runJudgeQuery(
        "employeedb",
        "sample",
        "INSERT INTO departments (name) VALUES ('Hacked')"
      )
    ).rejects.toBeDefined();
  });

  it("judgeSubmission: returns correct verdict for reference query", async () => {
    const question = getQuestion("select-all-departments");
    expect(question).toBeDefined();

    const result = await judgeSubmission(question!, question!.referenceQuery);
    expect(result.verdict).toBe("correct");
    expect(result.passed).toBe(3);
    expect(result.total).toBe(3);
    expect(result.error).toBeUndefined();
  });

  it("judgeSubmission: returns incorrect verdict and sampleDiff when sample fails", async () => {
    const question = getQuestion("select-all-departments");
    expect(question).toBeDefined();

    // Query that returns 0 rows or wrong rows
    const result = await judgeSubmission(
      question!,
      "SELECT * FROM departments WHERE 1 = 0"
    );

    expect(result.verdict).toBe("incorrect");
    expect(result.passed).toBe(0);
    expect(result.total).toBe(3);
    expect(result.sampleDiff).toBeDefined();
    expect(result.sampleDiff?.actualRows.length).toBe(0);
    expect(result.sampleDiff?.expectedRows.length).toBeGreaterThan(0);
  });

  it("judgeSubmission: returns error verdict when student query has syntax error", async () => {
    const question = getQuestion("select-all-departments");
    expect(question).toBeDefined();

    const result = await judgeSubmission(
      question!,
      "SELEKT * FORM departments"
    );

    expect(result.verdict).toBe("error");
    expect(result.passed).toBe(0);
    expect(result.total).toBe(3);
    expect(result.error?.code).toBe("SYNTAX_ERROR");
  });

  it("judgeSubmission: does NOT leak hidden test data when hidden test fails", async () => {
    const question = getQuestion("select-all-departments");
    expect(question).toBeDefined();

    // Hardcode an ID that only exists in sample or limit to 1 row
    // sample has multiple rows, but limiting to 1 will fail hidden or sample
    const result = await judgeSubmission(
      question!,
      "SELECT department_id, name FROM departments WHERE department_id = 1"
    );

    expect(result.verdict).toBe("incorrect");
    const jsonString = JSON.stringify(result);

    // Ensure hidden schema names are nowhere in the output
    expect(jsonString).not.toContain("ds_employeedb_hidden1");
    expect(jsonString).not.toContain("ds_employeedb_hidden2");
  });

  it("runJudgeQuery: blocks qualified hidden/cross-dataset schemas, information_schema, SLEEP, and BENCHMARK", async () => {
    const blockedQueries = [
      "SELECT * FROM ds_employeedb_hidden1.departments",
      "SELECT * FROM ds_employeedb_hidden2.departments",
      "SELECT * FROM ds_banking_sample.banking_primary",
      "SELECT * FROM quro_app.users",
      "SELECT TABLE_SCHEMA, TABLE_NAME FROM information_schema.TABLES",
      "SELECT SLEEP(3)",
      "SELECT BENCHMARK(50000000, SHA2('x', 256))",
      "SHOW DATABASES",
    ];

    for (const sql of blockedQueries) {
      await expect(runJudgeQuery("employeedb", "sample", sql)).rejects.toMatchObject({
        code: "FORBIDDEN_QUERY",
      });
    }
  });

  it("runJudgeQuery: aborts infinite recursive CTE with RECURSION_LIMIT and truncates oversized row sets cleanly", async () => {
    await expect(
      runJudgeQuery(
        "employeedb",
        "sample",
        "WITH RECURSIVE cte(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM cte WHERE n < 10000000) SELECT COUNT(*) FROM cte"
      )
    ).rejects.toMatchObject({
      code: "RECURSION_LIMIT",
    });

    const largeRows = await runJudgeQuery(
      "employeedb",
      "sample",
      "WITH RECURSIVE cte(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM cte WHERE n < 1000) SELECT a.n FROM cte a CROSS JOIN cte b LIMIT 5000"
    );
    expect(largeRows.truncated).toBe(true);
    expect(largeRows.rows.length).toBe(1000);
    expect(largeRows.rowCount).toBe(1001);
  });

  it("runJudgeQuery: rejects oversized result payloads exceeding 1 MB", async () => {
    await expect(
      runJudgeQuery("employeedb", "sample", "SELECT REPEAT('A', 2097152) AS blob_col")
    ).rejects.toMatchObject({
      code: "RESULT_TOO_LARGE",
    });
  });

  it("judgeSubmission: rejects non-DISTINCT query on distinct topic questions", async () => {
    const question = getQuestion("distinct-employee-departments");
    expect(question).toBeDefined();

    const withoutDistinct = await judgeSubmission(
      question!,
      "SELECT department_id FROM employees;"
    );
    expect(withoutDistinct.verdict).toBe("incorrect");

    const withDistinct = await judgeSubmission(question!, question!.referenceQuery);
    expect(withDistinct.verdict).toBe("correct");
  });

  it("runJudgeQuery: aborts huge cross joins on timeout", async () => {
    await expect(
      runJudgeQuery(
        "employeedb",
        "sample",
        "WITH RECURSIVE cte(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM cte WHERE n < 1000) SELECT COUNT(*) FROM cte a CROSS JOIN cte b CROSS JOIN cte c CROSS JOIN cte d"
      )
    ).rejects.toMatchObject({
      code: "TIMEOUT",
    });
  }, 15000);
});
