import { describe, it, expect } from "vitest";
import { compareResults, areCellsEqual, normalizeCell } from "@/server/judge/comparator";

describe("Comparator - Section 9 Comparison Rules", () => {
  // 1. Column count mismatch
  it("fails when column counts do not match", () => {
    const actual = { columns: ["id"], rows: [[1]] };
    const expected = { columns: ["id", "name"], rows: [[1, "Alice"]] };
    const res = compareResults(actual, expected);
    expect(res.matches).toBe(false);
    expect(res.reason).toBe("Expected 2 columns, got 1.");
  });

  // 2. Case-insensitive column matching in 'names' mode
  it("matches column names case-insensitively in 'names' mode", () => {
    const actual = { columns: ["FIRST_NAME", "SALARY"], rows: [["Alice", 100]] };
    const expected = { columns: ["first_name", "salary"], rows: [["Alice", 100]] };
    const res = compareResults(actual, expected, { columns: "names" });
    expect(res.matches).toBe(true);
  });

  // 3. Fails when required column is missing in 'names' mode
  it("fails when column name is missing in 'names' mode", () => {
    const actual = { columns: ["first_name", "wage"], rows: [["Alice", 100]] };
    const expected = { columns: ["first_name", "salary"], rows: [["Alice", 100]] };
    const res = compareResults(actual, expected, { columns: "names" });
    expect(res.matches).toBe(false);
    expect(res.reason).toContain('Missing expected column "salary"');
  });

  // 4. Reorders columns based on 'names' mode
  it("reorders columns in actual to match expected order in 'names' mode", () => {
    const actual = { columns: ["age", "name"], rows: [[30, "Bob"], [25, "Alice"]] };
    const expected = { columns: ["name", "age"], rows: [["Alice", 25], ["Bob", 30]] };
    const res = compareResults(actual, expected, { columns: "names", rows: "unordered" });
    expect(res.matches).toBe(true);
  });

  // 5. Positions mode ignores column names
  it("ignores column names in 'positions' mode", () => {
    const actual = { columns: ["c1", "c2"], rows: [[1, "test"]] };
    const expected = { columns: ["id", "val"], rows: [[1, "test"]] };
    const res = compareResults(actual, expected, { columns: "positions" });
    expect(res.matches).toBe(true);
  });

  // 6. NULL equals only NULL
  it("matches NULL to NULL correctly", () => {
    expect(areCellsEqual(null, null)).toBe(true);
    expect(areCellsEqual(undefined, null)).toBe(true);
  });

  // 7. NULL does not equal 0, empty string, or false
  it("does not match NULL to 0, empty string, or false", () => {
    expect(areCellsEqual(null, 0)).toBe(false);
    expect(areCellsEqual(null, "")).toBe(false);
    expect(areCellsEqual(null, false)).toBe(false);
    expect(areCellsEqual(0, null)).toBe(false);
  });

  // 8. Decimal exact after stripping trailing zeros ("10.50" equals "10.5")
  it("strips trailing zeros from decimals ('10.50' equals '10.5')", () => {
    expect(areCellsEqual("10.50", "10.5")).toBe(true);
    expect(areCellsEqual("10.00", "10")).toBe(true);
    expect(areCellsEqual("0.5000", "0.5")).toBe(true);
    expect(areCellsEqual("-5.20", "-5.2")).toBe(true);
  });

  // 9. Decimal values that differ do not match
  it("fails when decimal values differ", () => {
    expect(areCellsEqual("10.50", "10.51")).toBe(false);
    expect(areCellsEqual("10.01", "10.02")).toBe(false);
  });

  // 10. Float/double equal within 1e-6
  it("considers floats equal within 1e-6 tolerance", () => {
    expect(areCellsEqual(1.0000001, 1.0000002)).toBe(true);
    expect(areCellsEqual(0.1234567, 0.1234568)).toBe(true);
  });

  // 11. Float/double unequal outside 1e-6
  it("fails floats differing by more than 1e-6", () => {
    expect(areCellsEqual(1.0001, 1.0002)).toBe(false);
  });

  // 12. Integers exact match
  it("matches integers exactly", () => {
    expect(areCellsEqual(42, 42)).toBe(true);
    expect(areCellsEqual(-10, -10)).toBe(true);
    expect(areCellsEqual(42, 43)).toBe(false);
  });

  // 13. Numeric string vs Number
  it("matches numeric string to number if mathematically equal", () => {
    expect(areCellsEqual(100, "100")).toBe(true);
    expect(areCellsEqual("42.50", 42.5)).toBe(true);
  });

  // 14. Dates exact match
  it("matches Date objects", () => {
    const d1 = new Date("2024-01-01T00:00:00.000Z");
    const d2 = new Date("2024-01-01T00:00:00.000Z");
    const d3 = new Date("2024-01-02T00:00:00.000Z");
    expect(areCellsEqual(d1, d2)).toBe(true);
    expect(areCellsEqual(d1, d3)).toBe(false);
  });

  // 15. Date object vs ISO string
  it("matches Date object against ISO string", () => {
    const d = new Date("2024-05-15T10:30:00.000Z");
    expect(areCellsEqual(d, "2024-05-15T10:30:00.000Z")).toBe(true);
  });

  // 16. Strings exact and case-sensitive (no trimming)
  it("strictly checks strings case-sensitively without trimming", () => {
    expect(areCellsEqual("Hello", "Hello")).toBe(true);
    expect(areCellsEqual("Hello", "hello")).toBe(false);
    expect(areCellsEqual(" Hello ", "Hello")).toBe(false);
    expect(areCellsEqual("test\n", "test")).toBe(false);
  });

  // 17. Binary buffer comparison
  it("matches binary buffers by content", () => {
    const b1 = Buffer.from("abc", "utf8");
    const b2 = Buffer.from("abc", "utf8");
    const b3 = Buffer.from("xyz", "utf8");
    expect(areCellsEqual(b1, b2)).toBe(true);
    expect(areCellsEqual(b1, b3)).toBe(false);
  });

  // 18. Unordered mode matching regardless of row order
  it("matches identical rows in different orders in 'unordered' mode", () => {
    const actual = { columns: ["id", "val"], rows: [[2, "b"], [1, "a"]] };
    const expected = { columns: ["id", "val"], rows: [[1, "a"], [2, "b"]] };
    const res = compareResults(actual, expected, { rows: "unordered" });
    expect(res.matches).toBe(true);
  });

  // 19. Unordered mode fails when rows differ
  it("fails in 'unordered' mode when a row differs", () => {
    const actual = { columns: ["id", "val"], rows: [[1, "a"], [2, "c"]] };
    const expected = { columns: ["id", "val"], rows: [[1, "a"], [2, "b"]] };
    const res = compareResults(actual, expected, { rows: "unordered" });
    expect(res.matches).toBe(false);
  });

  // 20. Unordered multiset matching duplicate counts
  it("matches duplicates count in 'multiset' mode", () => {
    const actual = { columns: ["val"], rows: [["x"], ["x"], ["y"]] };
    const expected = { columns: ["val"], rows: [["y"], ["x"], ["x"]] };
    const res = compareResults(actual, expected, { rows: "unordered", duplicates: "multiset" });
    expect(res.matches).toBe(true);
  });

  // 21. Unordered multiset failing on duplicate count mismatch
  it("fails in 'multiset' mode if duplicate count differs", () => {
    const actual = { columns: ["val"], rows: [["x"], ["y"], ["y"]] };
    const expected = { columns: ["val"], rows: [["x"], ["x"], ["y"]] };
    const res = compareResults(actual, expected, { rows: "unordered", duplicates: "multiset" });
    expect(res.matches).toBe(false);
  });

  // 22. Set mode deduplicates rows
  it("deduplicates rows when duplicates is 'set'", () => {
    const actual = { columns: ["val"], rows: [["x"], ["x"], ["y"]] };
    const expected = { columns: ["val"], rows: [["x"], ["y"]] };
    const res = compareResults(actual, expected, { duplicates: "set" });
    expect(res.matches).toBe(true);
  });

  // 23. Set mode fails if distinct elements differ
  it("fails in 'set' mode if distinct values differ", () => {
    const actual = { columns: ["val"], rows: [["x"], ["x"], ["z"]] };
    const expected = { columns: ["val"], rows: [["x"], ["y"]] };
    const res = compareResults(actual, expected, { duplicates: "set" });
    expect(res.matches).toBe(false);
  });

  // 24. Ordered mode matches identical row sequences
  it("matches rows in exact sequence in 'ordered' mode", () => {
    const actual = { columns: ["id"], rows: [[1], [2], [3]] };
    const expected = { columns: ["id"], rows: [[1], [2], [3]] };
    const res = compareResults(actual, expected, { rows: "ordered" });
    expect(res.matches).toBe(true);
  });

  // 25. Ordered mode fails if order is flipped
  it("fails in 'ordered' mode if sequence does not match", () => {
    const actual = { columns: ["id"], rows: [[3], [2], [1]] };
    const expected = { columns: ["id"], rows: [[1], [2], [3]] };
    const res = compareResults(actual, expected, { rows: "ordered" });
    expect(res.matches).toBe(false);
    expect(res.reason).toContain("Mismatch at row 1");
  });

  // 26. Row count mismatch in multiset mode
  it("fails immediately when row count differs in multiset mode", () => {
    const actual = { columns: ["id"], rows: [[1]] };
    const expected = { columns: ["id"], rows: [[1], [2]] };
    const res = compareResults(actual, expected);
    expect(res.matches).toBe(false);
    expect(res.reason).toBe("Expected 2 rows, got 1.");
  });

  // 27. Both empty results match
  it("matches when both actual and expected are empty", () => {
    const actual = { columns: ["id", "val"], rows: [] };
    const expected = { columns: ["id", "val"], rows: [] };
    const res = compareResults(actual, expected);
    expect(res.matches).toBe(true);
  });

  // 28. Empty expected vs non-empty actual
  it("fails when expected is empty but actual has rows", () => {
    const actual = { columns: ["id"], rows: [[1]] };
    const expected = { columns: ["id"], rows: [] };
    const res = compareResults(actual, expected);
    expect(res.matches).toBe(false);
  });

  // 29. Non-empty expected vs empty actual
  it("fails when expected has rows but actual is empty", () => {
    const actual = { columns: ["id"], rows: [] };
    const expected = { columns: ["id"], rows: [[1]] };
    const res = compareResults(actual, expected);
    expect(res.matches).toBe(false);
  });

  // 30. Column aliases with underscores and special characters
  it("matches column aliases with underscores and numbers", () => {
    const actual = { columns: ["total_revenue_2024", "avg_dept_size"], rows: [[1000, 15]] };
    const expected = { columns: ["TOTAL_REVENUE_2024", "AVG_DEPT_SIZE"], rows: [[1000, 15]] };
    const res = compareResults(actual, expected);
    expect(res.matches).toBe(true);
  });

  // 31. Multi-column mixed types (int, string, decimal, date, null)
  it("matches multi-column rows with diverse types", () => {
    const date = new Date("2024-03-01T00:00:00.000Z");
    const actual = {
      columns: ["id", "name", "salary", "joined_at", "manager_id"],
      rows: [[101, "Alice", "75000.00", date, null]],
    };
    const expected = {
      columns: ["id", "name", "salary", "joined_at", "manager_id"],
      rows: [[101, "Alice", "75000", date, null]],
    };
    const res = compareResults(actual, expected);
    expect(res.matches).toBe(true);
  });

  // 32. Normalizes negative numbers and zeros
  it("properly normalizes zeros and negative decimals", () => {
    expect(normalizeCell("0.00")).toBe("__NUM__:0");
    expect(normalizeCell("-0.00")).toBe("__NUM__:0");
    expect(normalizeCell("-15.500")).toBe("__NUM__:-15.5");
  });

  // 33. Regression: 0 never equals empty or whitespace string
  it("does not treat 0 as equal to empty or whitespace strings", () => {
    expect(areCellsEqual(0, "")).toBe(false);
    expect(areCellsEqual("", 0)).toBe(false);
    expect(areCellsEqual(0, "   ")).toBe(false);
    expect(areCellsEqual("   ", 0)).toBe(false);
  });

  // 34. Regression: duplicate column names in 'names' mode map distinct positions
  it("maps duplicate column names to distinct column positions in 'names' mode", () => {
    const actual = { columns: ["id", "id"], rows: [[1, 99]] };
    const expected = { columns: ["id", "id"], rows: [[1, 2]] };
    const res = compareResults(actual, expected, { columns: "names" });
    expect(res.matches).toBe(false);
  });

  // 35. Regression: unordered mode honors 1e-6 float tolerance across rounding boundaries
  it("matches floats within 1e-6 across rounding boundaries in 'unordered' mode", () => {
    const actual = { columns: ["v"], rows: [[1.0000004], [2.0]] };
    const expected = { columns: ["v"], rows: [[2.0], [1.0000006]] };
    const res = compareResults(actual, expected, { rows: "unordered" });
    expect(res.matches).toBe(true);
  });

  // 36. Regression: ordered + set preserves first-occurrence sequence
  it("preserves row order when rows is 'ordered' and duplicates is 'set'", () => {
    const actual = { columns: ["v"], rows: [["b"], ["b"], ["a"]] };
    const expected = { columns: ["v"], rows: [["a"], ["b"]] };
    const res = compareResults(actual, expected, { rows: "ordered", duplicates: "set" });
    expect(res.matches).toBe(false);
  });
});
