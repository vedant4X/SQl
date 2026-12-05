export interface CompareOptions {
  columns?: "names" | "positions";
  rows?: "unordered" | "ordered";
  duplicates?: "multiset" | "set";
}

export interface CompareResult {
  matches: boolean;
  reason?: string;
}

export interface TabularData {
  columns: string[];
  rows: unknown[][];
}

/**
 * Normalizes a cell value according to Section 9 rules:
 * - NULL equals only NULL
 * - DECIMAL: exact after stripping trailing zeros ("10.50" equals "10.5", "10" equals "10.00")
 * - FLOAT or DOUBLE: equal within 1e-6 (absolute or relative)
 * - Integers: exact
 * - DATE: yyyy-mm-dd
 * - DATETIME: ISO string in UTC with milliseconds
 * - Strings: exact and case-sensitive with no trimming
 * - Binary: hex
 */
export function normalizeCell(val: unknown): string {
  if (val === null || val === undefined) {
    return "__NULL__";
  }

  if (Buffer.isBuffer(val)) {
    return `__HEX__:${val.toString("hex").toLowerCase()}`;
  }

  if (val instanceof Date) {
    // If midnight UTC with no ms and year-month-day only, format as yyyy-mm-dd
    return `__DATE__:${val.toISOString()}`;
  }

  // Handle boolean / tinyint
  if (typeof val === "boolean") {
    return `__BOOL__:${val ? "1" : "0"}`;
  }

  // If number
  if (typeof val === "number") {
    if (Number.isInteger(val)) {
      return `__NUM__:${val}`;
    }
    // Float / double: round to 6 decimal places for comparison
    return `__NUM__:${val.toFixed(6).replace(/0+$/, "").replace(/\.$/, "")}`;
  }

  // If string, check if it is a numeric or decimal string from mysql2 (e.g. "123.4500" or "75000.00" or "10")
  if (typeof val === "string") {
    if (/^-?\d+\.\d+$/.test(val)) {
      let trimmed = val.replace(/0+$/, "").replace(/\.$/, "");
      if (trimmed === "-0") trimmed = "0";
      return `__NUM__:${trimmed}`;
    }
    if (/^-?\d+$/.test(val) && val.length < 16) {
      const trimmed = val === "-0" ? "0" : val;
      return `__NUM__:${trimmed}`;
    }
    // Plain string: exact, case-sensitive, no trimming
    return `__STR__:${val}`;
  }

  return `__RAW__:${String(val)}`;
}

export function areCellsEqual(a: unknown, b: unknown): boolean {
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;

  // Buffer
  if (Buffer.isBuffer(a) && Buffer.isBuffer(b)) {
    return a.equals(b);
  }

  // Dates
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  if (a instanceof Date || b instanceof Date) {
    const aTime = a instanceof Date ? a.toISOString() : String(a);
    const bTime = b instanceof Date ? b.toISOString() : String(b);
    return aTime === bTime;
  }

  // Numbers (float / double within 1e-6 tolerance)
  if (typeof a === "number" && typeof b === "number") {
    if (Number.isInteger(a) && Number.isInteger(b)) {
      return a === b;
    }
    const diff = Math.abs(a - b);
    if (diff <= 1e-6) return true;
    const maxVal = Math.max(Math.abs(a), Math.abs(b));
    return maxVal > 0 && diff / maxVal <= 1e-6;
  }

  // Number vs numeric string (e.g. DECIMAL string from mysql2 vs number)
  if (typeof a === "number" && typeof b === "string" && b.trim() !== "" && !isNaN(Number(b))) {
    return areCellsEqual(a, Number(b));
  }
  if (typeof a === "string" && typeof b === "number" && a.trim() !== "" && !isNaN(Number(a))) {
    return areCellsEqual(Number(a), b);
  }

  // Decimal strings (strip trailing zeros: "10.50" equals "10.5", "10" equals "10.00")
  if (typeof a === "string" && typeof b === "string") {
    if (/^-?\d+(\.\d+)?$/.test(a) && /^-?\d+(\.\d+)?$/.test(b)) {
      let aTrimmed = a.includes(".") ? a.replace(/0+$/, "").replace(/\.$/, "") : a;
      let bTrimmed = b.includes(".") ? b.replace(/0+$/, "").replace(/\.$/, "") : b;
      if (aTrimmed === "-0") aTrimmed = "0";
      if (bTrimmed === "-0") bTrimmed = "0";
      if (aTrimmed === bTrimmed) return true;
    }
    // String exact, case-sensitive
    return a === b;
  }

  return normalizeCell(a) === normalizeCell(b);
}

function canonicalizeRow(row: unknown[]): string {
  return JSON.stringify(row.map(normalizeCell));
}

export function compareResults(
  actual: TabularData,
  expected: TabularData,
  options: CompareOptions = {}
): CompareResult {
  const columnMode = options.columns || "names";
  const rowMode = options.rows || "unordered";
  const duplicateMode = options.duplicates || "multiset";

  // 1. Column count must match
  if (actual.columns.length !== expected.columns.length) {
    return {
      matches: false,
      reason: `Expected ${expected.columns.length} columns, got ${actual.columns.length}.`,
    };
  }

  // 2. Column names (case-insensitive in "names" mode)
  let columnMapping: number[] = [];
  if (columnMode === "names") {
    const actualLower = actual.columns.map((c) => c.toLowerCase());
    const expectedLower = expected.columns.map((c) => c.toLowerCase());
    const usedIndices = new Set<number>();

    for (let i = 0; i < expectedLower.length; i++) {
      const idx = actualLower.findIndex((col, colIdx) => col === expectedLower[i] && !usedIndices.has(colIdx));
      if (idx === -1) {
        return {
          matches: false,
          reason: `Missing expected column "${expected.columns[i]}".`,
        };
      }
      usedIndices.add(idx);
      columnMapping.push(idx);
    }
  } else {
    // "positions" mode: compare purely by column order
    columnMapping = expected.columns.map((_, i) => i);
  }

  // Reorder actual columns to match expected order
  const reorderedActualRows = actual.rows.map((row) =>
    columnMapping.map((colIdx) => row[colIdx])
  );
  const expectedRows = expected.rows;

  // 3. Row count check (before set deduplication)
  if (duplicateMode !== "set" && reorderedActualRows.length !== expectedRows.length) {
    return {
      matches: false,
      reason: `Expected ${expectedRows.length} rows, got ${reorderedActualRows.length}.`,
    };
  }

  // 4. Set deduplication if requested (DISTINCT)
  if (duplicateMode === "set") {
    const dedupeOrdered = (rows: unknown[][]) => {
      const seen = new Set<string>();
      const out: unknown[][] = [];
      for (const r of rows) {
        const key = canonicalizeRow(r);
        if (!seen.has(key)) {
          seen.add(key);
          out.push(r);
        }
      }
      return out;
    };

    const actDeduped = dedupeOrdered(reorderedActualRows);
    const expDeduped = dedupeOrdered(expectedRows);

    if (actDeduped.length !== expDeduped.length) {
      return {
        matches: false,
        reason: `Expected ${expDeduped.length} distinct rows, got ${actDeduped.length}.`,
      };
    }

    if (rowMode === "ordered") {
      for (let r = 0; r < expDeduped.length; r++) {
        for (let c = 0; c < expDeduped[r].length; c++) {
          if (!areCellsEqual(actDeduped[r][c], expDeduped[r][c])) {
            return {
              matches: false,
              reason: `Mismatch at row ${r + 1}, column "${expected.columns[c]}".`,
            };
          }
        }
      }
      return { matches: true };
    }

    const actSet = actDeduped.map(canonicalizeRow).sort();
    const expSet = expDeduped.map(canonicalizeRow).sort();
    for (let i = 0; i < expSet.length; i++) {
      if (actSet[i] !== expSet[i]) {
        return {
          matches: false,
          reason: "Row mismatch in distinct results.",
        };
      }
    }
    return { matches: true };
  }

  // 5. Ordered mode: compare row by row
  if (rowMode === "ordered") {
    for (let r = 0; r < expectedRows.length; r++) {
      const expRow = expectedRows[r];
      const actRow = reorderedActualRows[r];
      for (let c = 0; c < expRow.length; c++) {
        if (!areCellsEqual(actRow[c], expRow[c])) {
          return {
            matches: false,
            reason: `Mismatch at row ${r + 1}, column "${expected.columns[c]}".`,
          };
        }
      }
    }
    return { matches: true };
  }

  // 6. Unordered multiset mode: sort by canonicalized representation, then fall back to tolerance-aware cell check
  const actSorted = [...reorderedActualRows].sort((a, b) =>
    canonicalizeRow(a).localeCompare(canonicalizeRow(b))
  );
  const expSorted = [...expectedRows].sort((a, b) =>
    canonicalizeRow(a).localeCompare(canonicalizeRow(b))
  );

  for (let i = 0; i < expSorted.length; i++) {
    const actKey = canonicalizeRow(actSorted[i]);
    const expKey = canonicalizeRow(expSorted[i]);
    if (actKey !== expKey) {
      const cellsMatch = expSorted[i].every((expCell, c) =>
        areCellsEqual(actSorted[i][c], expCell)
      );
      if (!cellsMatch) {
        return {
          matches: false,
          reason: "Row content mismatch in unordered results.",
        };
      }
    }
  }

  return { matches: true };
}
