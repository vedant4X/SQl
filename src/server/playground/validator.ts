import {
  BLOCKED_FUNCTIONS,
  SqlValidationError,
  tokenizeSql,
  type SqlToken,
} from "@/server/judge/validator";

export type PlaygroundStatementKind =
  | "read"
  | "ddl_create"
  | "ddl_drop"
  | "ddl_alter"
  | "dml_write";

export interface ValidatedPlaygroundStatement {
  sql: string;
  kind: PlaygroundStatementKind;
}

const RESTRICTED_SCHEMA_RE =
  /^(?:ds_|play_|qp_|quro_app$|information_schema$|mysql$|performance_schema$|sys$)/i;

const ALLOWED_SHOW_TARGETS = new Set([
  "TABLES",
  "COLUMNS",
  "FIELDS",
  "INDEX",
  "INDEXES",
  "KEYS",
  "CREATE",
]);

const FORBIDDEN_LEADING_KEYWORDS = new Set([
  "USE",
  "SET",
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
  "HELP",
  "INSTALL",
  "UNINSTALL",
  "CLONE",
  "RESTART",
]);

const FORBIDDEN_DDL_TARGETS = new Set([
  "DATABASE",
  "SCHEMA",
  "USER",
  "ROLE",
  "VIEW",
  "TRIGGER",
  "PROCEDURE",
  "FUNCTION",
  "EVENT",
  "TABLESPACE",
  "SERVER",
  "LOGFILE",
  "SPATIAL",
  "RESOURCE",
]);

/**
 * Splits multi-statement playground SQL at top-level semicolons outside quotes and comments.
 * Enforces length, NUL-byte, and statement count caps.
 */
export function splitPlaygroundStatements(
  sql: string,
  maxLength = 10000,
  maxStatements = 20
): string[] {
  if (typeof sql !== "string" || !sql.trim()) {
    throw new SqlValidationError("EMPTY_QUERY", "Query text cannot be empty.");
  }
  if (sql.includes("\0")) {
    throw new SqlValidationError("FORBIDDEN_QUERY", "Null bytes are not permitted in SQL queries.");
  }
  if (sql.length > maxLength) {
    throw new SqlValidationError(
      "QUERY_TOO_LONG",
      `Query exceeds maximum allowed length of ${maxLength} characters.`
    );
  }

  // Run tokenizer once across full input to validate quotes, comments, and conditional /*! */ comments
  tokenizeSql(sql);

  const statements: string[] = [];
  let start = 0;
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];

    // Skip # comment
    if (ch === "#") {
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }

    // Skip -- comment
    if (ch === "-" && sql[i + 1] === "-" && (i + 2 >= sql.length || /[\s-]/.test(sql[i + 2]))) {
      i += 2;
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }

    // Skip /* ... */ block comment
    if (ch === "/" && sql[i + 1] === "*") {
      const closeIdx = sql.indexOf("*/", i + 2);
      if (closeIdx === -1) {
        throw new SqlValidationError("SYNTAX_ERROR", "Unterminated block comment in SQL query.");
      }
      i = closeIdx + 2;
      continue;
    }

    // Skip single, double, or backtick quoted spans
    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      i++;
      while (i < sql.length) {
        if (sql[i] === "\\" && quote !== "`") {
          i += 2;
          continue;
        }
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    if (ch === ";") {
      const segment = sql.slice(start, i).trim();
      if (segment.length > 0 && tokenizeSql(segment).length > 0) {
        statements.push(segment);
      }
      start = i + 1;
    }

    i++;
  }

  const tail = sql.slice(start).trim();
  if (tail.length > 0 && tokenizeSql(tail).length > 0) {
    statements.push(tail);
  }

  if (statements.length === 0) {
    throw new SqlValidationError("EMPTY_QUERY", "Query text cannot be empty.");
  }

  if (statements.length > maxStatements) {
    throw new SqlValidationError(
      "TOO_MANY_STATEMENTS",
      `Too many SQL statements (${statements.length}). Maximum allowed per run is ${maxStatements}.`
    );
  }

  return statements;
}

function classifyStatement(tokens: SqlToken[]): PlaygroundStatementKind {
  let firstIdx = 0;
  while (firstIdx < tokens.length && tokens[firstIdx].type === "punct" && tokens[firstIdx].value === "(") {
    firstIdx++;
  }

  const first = tokens[firstIdx];
  const second = tokens[firstIdx + 1];
  const third = tokens[firstIdx + 2];

  if (!first || first.type !== "word") {
    throw new SqlValidationError("SYNTAX_ERROR", "SQL statement must start with a valid keyword.");
  }

  const lead = first.upper;
  if (FORBIDDEN_LEADING_KEYWORDS.has(lead)) {
    throw new SqlValidationError(
      "FORBIDDEN_QUERY",
      `Statement type '${lead}' is not permitted in the playground.`
    );
  }

  if (lead === "SELECT" || lead === "WITH" || lead === "DESCRIBE" || lead === "DESC" || lead === "EXPLAIN") {
    return "read";
  }

  if (lead === "SHOW") {
    if (!second || second.type !== "word" || !ALLOWED_SHOW_TARGETS.has(second.upper)) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Only SHOW TABLES, SHOW COLUMNS, SHOW CREATE TABLE, and SHOW INDEXES are permitted."
      );
    }
    if (second.upper === "CREATE" && third?.upper !== "TABLE") {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Only SHOW CREATE TABLE is permitted."
      );
    }
    // Block SHOW TABLES FROM/IN <other_schema>
    for (let i = firstIdx + 1; i < tokens.length; i++) {
      if (tokens[i].type === "word" && (tokens[i].upper === "FROM" || tokens[i].upper === "IN")) {
        const prevWord = tokens[i - 1]?.upper;
        if (prevWord !== "COLUMNS" && prevWord !== "FIELDS" && prevWord !== "INDEX" && prevWord !== "INDEXES" && prevWord !== "KEYS") {
          throw new SqlValidationError(
            "FORBIDDEN_QUERY",
            "Cross-schema SHOW ... FROM is not permitted."
          );
        }
        // Even in SHOW COLUMNS FROM table FROM db, forbid trailing FROM/IN
        for (let j = i + 1; j < tokens.length; j++) {
          if (tokens[j].type === "word" && (tokens[j].upper === "FROM" || tokens[j].upper === "IN")) {
            throw new SqlValidationError(
              "FORBIDDEN_QUERY",
              "Cross-schema SHOW ... FROM is not permitted."
            );
          }
        }
      }
    }
    return "read";
  }

  if (lead === "CREATE") {
    let target = second;
    if (second?.type === "word" && (second.upper === "TEMPORARY" || second.upper === "UNIQUE" || second.upper === "FULLTEXT" || second.upper === "SPATIAL")) {
      target = third;
    }
    if (
      second?.type === "word" &&
      second.upper === "DEFINER"
    ) {
      throw new SqlValidationError("FORBIDDEN_QUERY", "DEFINER objects are not permitted.");
    }
    if (!target || target.type !== "word") {
      throw new SqlValidationError("FORBIDDEN_QUERY", "Unsupported CREATE statement.");
    }
    if (target.upper !== "TABLE" && target.upper !== "INDEX") {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        `CREATE ${target.upper} is not permitted. Only CREATE TABLE and CREATE INDEX are allowed.`
      );
    }
    return "ddl_create";
  }

  if (lead === "ALTER") {
    if (!second || second.type !== "word" || second.upper !== "TABLE") {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Only ALTER TABLE is permitted in the playground."
      );
    }
    return "ddl_alter";
  }

  if (lead === "DROP") {
    let target = second;
    if (second?.type === "word" && second.upper === "TEMPORARY") {
      target = third;
    }
    if (!target || target.type !== "word" || (target.upper !== "TABLE" && target.upper !== "INDEX")) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Only DROP TABLE and DROP INDEX are permitted in the playground."
      );
    }
    return "ddl_drop";
  }

  if (lead === "TRUNCATE" || lead === "RENAME") {
    if (lead === "RENAME" && second?.upper !== "TABLE") {
      throw new SqlValidationError("FORBIDDEN_QUERY", "Only RENAME TABLE is permitted.");
    }
    return "ddl_drop";
  }

  if (lead === "INSERT" || lead === "UPDATE" || lead === "DELETE" || lead === "REPLACE") {
    return "dml_write";
  }

  throw new SqlValidationError(
    "FORBIDDEN_QUERY",
    `Statement '${lead}' is not permitted in the playground.`
  );
}

/**
 * Validates a single SQL statement for playground execution inside `ownSchema`.
 * Blocks cross-schema access, system metadata probing, DoS functions, and privilege escalation.
 */
export function validatePlaygroundStatement(
  stmtSql: string,
  ownSchema: string
): ValidatedPlaygroundStatement {
  const tokens = tokenizeSql(stmtSql);
  if (tokens.length === 0) {
    throw new SqlValidationError("EMPTY_QUERY", "Statement cannot be empty.");
  }

  const kind = classifyStatement(tokens);
  const ownLower = ownSchema.toLowerCase();

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];

    // Block system variables (@@version, @@datadir, etc.) and user variable writes
    if (tok.type === "var" && tok.value.startsWith("@@")) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "System variables (@@...) are not permitted."
      );
    }

    // Block dangerous functions (SLEEP, BENCHMARK, LOAD_FILE, GET_LOCK, etc.)
    if (
      (tok.type === "word" || tok.type === "ident") &&
      next?.type === "punct" &&
      next.value === "(" &&
      BLOCKED_FUNCTIONS.has(tok.upper)
    ) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        `Function ${tok.upper}() is not permitted in the playground.`
      );
    }

    // Block INTO OUTFILE / INTO DUMPFILE / INTO @var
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

    // Block DATA DIRECTORY / INDEX DIRECTORY / TABLESPACE / DEFINER keywords
    if (tok.type === "word") {
      if (tok.upper === "DEFINER" || tok.upper === "TABLESPACE") {
        throw new SqlValidationError(
          "FORBIDDEN_QUERY",
          `Clause '${tok.upper}' is not permitted in the playground.`
        );
      }
      if (
        (tok.upper === "DATA" || tok.upper === "INDEX") &&
        next?.type === "word" &&
        next.upper === "DIRECTORY"
      ) {
        throw new SqlValidationError(
          "FORBIDDEN_QUERY",
          "DATA DIRECTORY and INDEX DIRECTORY options are not permitted."
        );
      }
      // Block nested FORBIDDEN_DDL_TARGETS after CREATE/DROP/ALTER inside complex scripts
      if (
        (tok.upper === "CREATE" || tok.upper === "DROP" || tok.upper === "ALTER") &&
        next?.type === "word" &&
        FORBIDDEN_DDL_TARGETS.has(next.upper)
      ) {
        throw new SqlValidationError(
          "FORBIDDEN_QUERY",
          `${tok.upper} ${next.upper} is not permitted in the playground.`
        );
      }
    }

    // Block any restricted schema qualifier (play_other, ds_*, qp_*, quro_app, information_schema, mysql, performance_schema, sys)
    if (
      (tok.type === "word" || tok.type === "ident") &&
      next?.type === "punct" &&
      next.value === "." &&
      tok.value.toLowerCase() !== ownLower &&
      RESTRICTED_SCHEMA_RE.test(tok.value)
    ) {
      throw new SqlValidationError(
        "FORBIDDEN_QUERY",
        "Cross-schema and system database references are not permitted."
      );
    }

    // Block explicit schema qualification in DDL targets (CREATE/DROP/ALTER/TRUNCATE/RENAME <schema>.<table>)
    if (
      (tok.type === "word" || tok.type === "ident") &&
      next?.type === "punct" &&
      next.value === "."
    ) {
      const prev = tokens[i - 1];
      if (
        prev?.type === "word" &&
        (prev.upper === "TABLE" ||
          prev.upper === "INTO" ||
          prev.upper === "TO" ||
          prev.upper === "TRUNCATE" ||
          prev.upper === "FROM" ||
          prev.upper === "JOIN" ||
          prev.upper === "UPDATE")
      ) {
        if (tok.value.toLowerCase() !== ownLower) {
          throw new SqlValidationError(
            "FORBIDDEN_QUERY",
            "Cross-schema references are not permitted in playground statements."
          );
        }
      }
    }
  }

  return { sql: stmtSql, kind };
}
