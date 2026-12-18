export interface SqlToken {
  type: "word" | "ident" | "string" | "number" | "punct" | "var" | "op";
  value: string;
  upper: string;
}

export class SqlValidationError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SqlValidationError";
    this.code = code;
  }
}

export const BLOCKED_FUNCTIONS = new Set([
  "SLEEP",
  "BENCHMARK",
  "GET_LOCK",
  "RELEASE_LOCK",
  "IS_FREE_LOCK",
  "IS_USED_LOCK",
  "RELEASE_ALL_LOCKS",
  "WAIT_FOR_EXECUTED_GTID_SET",
  "MASTER_POS_WAIT",
  "SOURCE_POS_WAIT",
  "LOAD_FILE",
  "SYS_EXEC",
  "SYS_EVAL",
]);

const RESTRICTED_SCHEMA_RE =
  /^(?:ds_|play_|quro_app$|information_schema$|mysql$|performance_schema$|sys$)/i;

const FORBIDDEN_LEADING_KEYWORDS = new Set([
  "SHOW",
  "USE",
  "SET",
  "DESCRIBE",
  "DESC",
  "EXPLAIN",
  "HELP",
  "INSERT",
  "UPDATE",
  "DELETE",
  "REPLACE",
  "CREATE",
  "ALTER",
  "DROP",
  "TRUNCATE",
  "RENAME",
  "GRANT",
  "REVOKE",
  "CALL",
  "DO",
  "HANDLER",
  "LOCK",
  "UNLOCK",
  "BEGIN",
  "START",
  "COMMIT",
  "ROLLBACK",
  "SAVEPOINT",
  "PREPARE",
  "EXECUTE",
  "DEALLOCATE",
  "LOAD",
  "IMPORT",
  "ANALYZE",
  "CHECK",
  "OPTIMIZE",
  "REPAIR",
  "RESET",
  "FLUSH",
  "KILL",
  "SHUTDOWN",
  "PURGE",
  "XA",
]);

const CLAUSE_END_FROM_WORDS = new Set([
  "WHERE",
  "GROUP",
  "HAVING",
  "ORDER",
  "LIMIT",
  "UNION",
  "INTERSECT",
  "EXCEPT",
  "WINDOW",
  "ON",
  "USING",
  "SET",
  "FOR",
  "INTO",
]);

function readQuoted(sql: string, start: number, quoteChar: string): { value: string; next: number } {
  let i = start + 1;
  let value = "";

  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "\\" && quoteChar !== "`") {
      if (i + 1 >= sql.length) {
        throw new SqlValidationError("SYNTAX_ERROR", "Unterminated escape sequence in SQL literal.");
      }
      value += sql[i + 1];
      i += 2;
      continue;
    }
    if (ch === quoteChar) {
      if (sql[i + 1] === quoteChar) {
        value += quoteChar;
        i += 2;
        continue;
      }
      return { value, next: i + 1 };
    }
    value += ch;
    i++;
  }

  throw new SqlValidationError("SYNTAX_ERROR", "Unterminated quoted token in SQL query.");
}

/**
 * Tokenizes MySQL SQL while stripping safe comments and rejecting executable conditional comments (/*! ... *\/).
 */
export function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];

    // Whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Hash comment
    if (ch === "#") {
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }

    // Dash-dash comment (-- followed by whitespace or EOF)
    if (ch === "-" && sql[i + 1] === "-" && (i + 2 >= sql.length || /[\s-]/.test(sql[i + 2]))) {
      i += 2;
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }

    // Block comment
    if (ch === "/" && sql[i + 1] === "*") {
      if (sql[i + 2] === "!") {
        throw new SqlValidationError(
          "FORBIDDEN_QUERY",
          "MySQL conditional comments (/*! ... */) are not permitted."
        );
      }
      const closeIdx = sql.indexOf("*/", i + 2);
      if (closeIdx === -1) {
        throw new SqlValidationError("SYNTAX_ERROR", "Unterminated block comment in SQL query.");
      }
      i = closeIdx + 2;
      continue;
    }

    // Quoted strings and backticked identifiers
    if (ch === "`") {
      const { value, next } = readQuoted(sql, i, "`");
      tokens.push({ type: "ident", value, upper: value.toUpperCase() });
      i = next;
      continue;
    }

    if (ch === "'" || ch === '"') {
      const { value, next } = readQuoted(sql, i, ch);
      tokens.push({ type: "string", value, upper: value.toUpperCase() });
      i = next;
      continue;
    }

    // User / System variables (@var or @@sysvar)
    if (ch === "@") {
      let j = i + 1;
      const isSystemVar = sql[j] === "@";
      if (isSystemVar) j++;
      while (j < sql.length && /[A-Za-z0-9_$.]/.test(sql[j])) j++;
      const val = sql.slice(i, j);
      tokens.push({ type: "var", value: val, upper: val.toUpperCase() });
      i = j;
      continue;
    }

    // Punctuation
    if ("(),;.".includes(ch)) {
      tokens.push({ type: "punct", value: ch, upper: ch });
      i++;
      continue;
    }

    // Numeric literals (keep decimals together so 0.08 is a single token, not 0 . 08)
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < sql.length && /[0-9]/.test(sql[j])) j++;
      if (sql[j] === "." && /[0-9]/.test(sql[j + 1] || "")) {
        j++;
        while (j < sql.length && /[0-9]/.test(sql[j])) j++;
      }
      if ((sql[j] === "e" || sql[j] === "E") && /[0-9+-]/.test(sql[j + 1] || "")) {
        j++;
        if (sql[j] === "+" || sql[j] === "-") j++;
        while (j < sql.length && /[0-9]/.test(sql[j])) j++;
      }
      const val = sql.slice(i, j);
      tokens.push({ type: "number", value: val, upper: val });
      i = j;
      continue;
    }

    // Words / Identifiers
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /[A-Za-z0-9_$]/.test(sql[j])) j++;
      const val = sql.slice(i, j);
      tokens.push({ type: "word", value: val, upper: val.toUpperCase() });
      i = j;
      continue;
    }

    // Operators
    tokens.push({ type: "op", value: ch, upper: ch });
    i++;
  }

  return tokens;
}

/**
 * Validates that a student SQL query is a safe, single-statement SELECT/WITH query
 * without schema-qualified access, system schema probes, DoS primitives, or file/lock calls.
 */
export function validateStudentSql(sql: string, maxQueryLength = 10000): void {
  if (typeof sql !== "string" || !sql.trim()) {
    throw new SqlValidationError("EMPTY_QUERY", "Query text cannot be empty.");
  }

  if (sql.includes("\0")) {
    throw new SqlValidationError("FORBIDDEN_QUERY", "Null bytes are not permitted in SQL queries.");
  }

  if (sql.length > maxQueryLength) {
    throw new SqlValidationError(
      "QUERY_TOO_LONG",
      `Query exceeds maximum allowed length of ${maxQueryLength} characters.`
    );
  }

  const tokens = tokenizeSql(sql);
  if (tokens.length === 0) {
    throw new SqlValidationError("EMPTY_QUERY", "Query text cannot be empty.");
  }

  // Reject multiple statements (allow only a single optional trailing semicolon)
  const semiIdx = tokens.findIndex((t) => t.type === "punct" && t.value === ";");
  if (semiIdx !== -1) {
    if (semiIdx < tokens.length - 1) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Multiple SQL statements are not permitted."
      );
    }
    tokens.pop();
  }

  if (tokens.length === 0) {
    throw new SqlValidationError("EMPTY_QUERY", "Query text cannot be empty.");
  }

  // Top-level statement must be SELECT or WITH (allowing leading parentheses)
  let firstIdx = 0;
  while (firstIdx < tokens.length && tokens[firstIdx].type === "punct" && tokens[firstIdx].value === "(") {
    firstIdx++;
  }

  const firstToken = tokens[firstIdx];
  if (!firstToken || firstToken.type !== "word") {
    throw new SqlValidationError(
      "SYNTAX_ERROR",
      "MySQL syntax error: Query must begin with SELECT or WITH."
    );
  }

  if (firstToken.upper !== "SELECT" && firstToken.upper !== "WITH") {
    if (FORBIDDEN_LEADING_KEYWORDS.has(firstToken.upper)) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Only single-statement SELECT and WITH queries are permitted."
      );
    }
    throw new SqlValidationError(
      "SYNTAX_ERROR",
      "MySQL syntax error near '" + firstToken.value + "': Query must begin with SELECT or WITH."
    );
  }

  // Track subquery context per parenthesis nesting depth
  let depth = 0;
  const isSubqueryAtDepth: Record<number, boolean> = { 0: true };
  const inFromListAtDepth: Record<number, boolean> = { 0: false };
  const expectTableAtDepth: Record<number, boolean> = { 0: false };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    const next2 = tokens[i + 2];

    // Block system variables (@@version, @@datadir, etc.)
    if (tok.type === "var" && tok.value.startsWith("@@")) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "System variables (@@...) are not permitted."
      );
    }

    // Block dangerous function calls
    if (
      (tok.type === "word" || tok.type === "ident") &&
      next?.type === "punct" &&
      next.value === "(" &&
      BLOCKED_FUNCTIONS.has(tok.upper)
    ) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        `Function ${tok.upper}() is not permitted in practice queries.`
      );
    }

    // Block INTO OUTFILE / INTO DUMPFILE / INTO @var and FOR UPDATE / FOR SHARE / LOCK IN SHARE MODE
    if (tok.type === "word" && tok.upper === "INTO") {
      if (
        (next?.type === "word" && (next.upper === "OUTFILE" || next.upper === "DUMPFILE")) ||
        next?.type === "var"
      ) {
        throw new SqlValidationError(
          "FORBIDDEN_QUERY",
          "INTO OUTFILE, INTO DUMPFILE, and variable assignment are not permitted."
        );
      }
    }

    if (tok.type === "word" && tok.upper === "FOR" && next?.type === "word") {
      if (next.upper === "UPDATE" || next.upper === "SHARE") {
        throw new SqlValidationError(
          "FORBIDDEN_QUERY",
          "Row locking clauses (FOR UPDATE / FOR SHARE) are not permitted."
        );
      }
    }

    if (
      tok.type === "word" &&
      tok.upper === "LOCK" &&
      next?.type === "word" &&
      next.upper === "IN" &&
      next2?.type === "word" &&
      next2.upper === "SHARE"
    ) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Row locking clauses (LOCK IN SHARE MODE) are not permitted."
      );
    }

    if (tok.type === "word" && tok.upper === "HANDLER") {
      throw new SqlValidationError("FORBIDDEN_QUERY", "HANDLER statements are not permitted.");
    }

    // Block restricted schema qualifiers anywhere (ds_*, play_*, quro_app, information_schema, mysql, performance_schema, sys)
    if (
      (tok.type === "word" || tok.type === "ident") &&
      next?.type === "punct" &&
      next.value === "." &&
      RESTRICTED_SCHEMA_RE.test(tok.value)
    ) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Access to restricted schemas and system metadata is not permitted."
      );
    }

    // Parenthesis depth & subquery tracking
    if (tok.type === "punct" && tok.value === "(") {
      expectTableAtDepth[depth] = false;
      depth++;
      // Determine if the parenthesized block starts a subquery
      let k = i + 1;
      while (k < tokens.length && tokens[k].type === "punct" && tokens[k].value === "(") {
        k++;
      }
      const subFirst = tokens[k];
      isSubqueryAtDepth[depth] =
        subFirst?.type === "word" && (subFirst.upper === "SELECT" || subFirst.upper === "WITH");
      inFromListAtDepth[depth] = false;
      expectTableAtDepth[depth] = false;
      continue;
    }

    if (tok.type === "punct" && tok.value === ")") {
      if (depth === 0) {
        throw new SqlValidationError("SYNTAX_ERROR", "MySQL syntax error: Unmatched closing parenthesis ')'.");
      }
      delete isSubqueryAtDepth[depth];
      delete inFromListAtDepth[depth];
      delete expectTableAtDepth[depth];
      depth = depth - 1;
      continue;
    }

    if (!isSubqueryAtDepth[depth]) {
      continue;
    }

    // Track FROM / JOIN table factor positions within subqueries
    if (tok.type === "word" && (tok.upper === "FROM" || tok.upper === "JOIN")) {
      inFromListAtDepth[depth] = true;
      expectTableAtDepth[depth] = true;
      continue;
    }

    if (tok.type === "punct" && tok.value === "," && inFromListAtDepth[depth]) {
      expectTableAtDepth[depth] = true;
      continue;
    }

    if (tok.type === "word" && CLAUSE_END_FROM_WORDS.has(tok.upper)) {
      inFromListAtDepth[depth] = false;
      expectTableAtDepth[depth] = false;
      continue;
    }

    if (expectTableAtDepth[depth]) {
      if (
        (tok.type === "word" || tok.type === "ident" || tok.type === "string") &&
        next?.type === "punct" &&
        next.value === "."
      ) {
        throw new SqlValidationError(
          "FORBIDDEN_QUERY",
          "Schema-qualified table references (schema.table) are not permitted."
        );
      }
      expectTableAtDepth[depth] = false;
    }
  }

  if (depth !== 0) {
    throw new SqlValidationError("SYNTAX_ERROR", "MySQL syntax error: Unclosed parenthesis '(' in query.");
  }
}
