import { describe, it, expect } from "vitest";
import { formatFriendlyMySqlError } from "@/server/judge/errors";

describe("MySQL Error Sanitization (src/server/judge/errors.ts)", () => {
  it("strips single-quoted and backticked hidden/sample schema prefixes on errno 1146", () => {
    const res1 = formatFriendlyMySqlError({
      errno: 1146,
      sqlMessage: "Table 'ds_employeedb_hidden1.nonexistent_tbl' doesn't exist",
    });
    expect(res1.code).toBe("UNKNOWN_TABLE");
    expect(res1.message).not.toContain("ds_employeedb_hidden1");
    expect(res1.message).toContain("nonexistent_tbl");

    const res2 = formatFriendlyMySqlError({
      errno: 1146,
      sqlMessage: "Table `ds_employeedb_sample`.`missing_tbl` doesn't exist",
    });
    expect(res2.code).toBe("UNKNOWN_TABLE");
    expect(res2.message).not.toContain("ds_employeedb_sample");
  });

  it("redacts MySQL usernames and hosts on permission denied (1142 / 1044)", () => {
    const res = formatFriendlyMySqlError({
      errno: 1142,
      sqlMessage: "SELECT command denied to user 'quro_ro_user'@'localhost' for table 'users'",
    });
    expect(res.code).toBe("PERMISSION_DENIED");
    expect(res.message).not.toContain("quro_ro_user");
    expect(res.message).not.toContain("localhost");

    const dbDenied = formatFriendlyMySqlError({
      errno: 1044,
      sqlMessage: "Access denied for user 'quro_ro_user'@'%' to database 'ds_employeedb_hidden1'",
    });
    expect(dbDenied.code).toBe("PERMISSION_DENIED");
    expect(dbDenied.message).not.toContain("ds_employeedb_hidden1");
    expect(dbDenied.message).not.toContain("quro_ro_user");
  });

  it("maps CTE recursion depth error 3636 to RECURSION_LIMIT", () => {
    const res = formatFriendlyMySqlError({
      errno: 3636,
      sqlMessage: "Recursive query aborted after 1001 iterations.",
    });
    expect(res.code).toBe("RECURSION_LIMIT");
  });
});
