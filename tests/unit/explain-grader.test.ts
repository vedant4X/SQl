import { describe, expect, it } from "vitest";
import { evaluatePlanCheck, extractPlanSummary } from "@/server/judge/explain";

const FULL_SCAN_FILESORT_PLAN = {
  query_block: {
    select_id: 1,
    ordering_operation: {
      using_filesort: true,
      grouping_operation: {
        using_temporary_table: true,
        using_filesort: false,
        table: {
          table_name: "orders",
          access_type: "ALL",
          possible_keys: ["idx_orders_date"],
          rows_examined_per_scan: 1200,
          filtered: "10.00",
        },
      },
    },
  },
};

const COVERING_INDEX_PLAN = {
  query_block: {
    select_id: 1,
    nested_loop: [
      {
        table: {
          table_name: "orders",
          access_type: "range",
          possible_keys: ["idx_orders_customer_date"],
          key: "idx_orders_customer_date",
          used_key_parts: ["customer_id", "order_date"],
          rows_examined_per_scan: 42,
          using_index: true,
          filtered: "100.00",
        },
      },
      {
        table: {
          table_name: "customers",
          access_type: "eq_ref",
          possible_keys: ["PRIMARY"],
          key: "PRIMARY",
          used_key_parts: ["customer_id"],
          rows_examined_per_scan: 1,
          using_index: false,
          filtered: "100.00",
        },
      },
    ],
  },
};

describe("EXPLAIN FORMAT=JSON execution-plan grader", () => {
  it("extracts tables, filesort, temporary table, and rows examined from nested JSON", () => {
    const summary = extractPlanSummary(JSON.stringify(FULL_SCAN_FILESORT_PLAN));
    expect(summary.hasFilesort).toBe(true);
    expect(summary.hasTemporaryTable).toBe(true);
    expect(summary.totalRowsExamined).toBe(1200);
    expect(summary.tables).toEqual([
      {
        tableName: "orders",
        accessType: "ALL",
        key: null,
        possibleKeys: ["idx_orders_date"],
        usedKeyParts: [],
        rowsExaminedPerScan: 1200,
        usingIndex: false,
        filtered: 10,
      },
    ]);
  });

  it("extracts covering index and composite key parts from nested_loop plans", () => {
    const summary = extractPlanSummary(COVERING_INDEX_PLAN);
    expect(summary.hasFilesort).toBe(false);
    expect(summary.hasTemporaryTable).toBe(false);
    expect(summary.totalRowsExamined).toBe(43);
    expect(summary.tables).toHaveLength(2);
    expect(summary.tables[0]).toMatchObject({
      tableName: "orders",
      accessType: "range",
      key: "idx_orders_customer_date",
      usedKeyParts: ["customer_id", "order_date"],
      usingIndex: true,
    });
    expect(summary.tables[1]).toMatchObject({
      tableName: "customers",
      accessType: "eq_ref",
      key: "PRIMARY",
      usingIndex: false,
    });
  });

  it("fails full table scan, filesort, temporary table, and row-cap checks", () => {
    const summary = extractPlanSummary(FULL_SCAN_FILESORT_PLAN);
    const result = evaluatePlanCheck(summary, {
      forbidFullTableScan: true,
      allowedAccessTypes: { orders: ["range", "ref", "eq_ref"] },
      requireIndexOn: { orders: "idx_orders_date" },
      requireCoveringIndexOn: ["orders"],
      forbidFilesort: true,
      forbidTemporaryTable: true,
      maxRowsExamined: 500,
    });

    expect(result.passed).toBe(false);
    expect(result.failures).toHaveLength(7);
    expect(result.failures[0]).toContain("full table scan");
    expect(result.failures.some((f) => f.includes("filesort"))).toBe(true);
    expect(result.failures.some((f) => f.includes("temporary table"))).toBe(true);
    expect(result.failures.some((f) => f.includes("covering index"))).toBe(true);
  });

  it("passes when index, covering index, access types, and row budget satisfy rules", () => {
    const summary = extractPlanSummary(COVERING_INDEX_PLAN);
    const result = evaluatePlanCheck(summary, {
      forbidFullTableScan: ["orders", "customers"],
      allowedAccessTypes: {
        orders: ["range", "ref"],
        customers: ["eq_ref", "const"],
      },
      requireIndexOn: {
        orders: ["idx_orders_customer_date", "idx_orders_date"],
        customers: true,
      },
      requireCoveringIndexOn: ["orders"],
      forbidFilesort: true,
      forbidTemporaryTable: true,
      maxRowsExamined: 100,
    });

    expect(result.passed).toBe(true);
    expect(result.failures).toEqual([]);
  });
});
