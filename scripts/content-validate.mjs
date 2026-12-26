import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { z } from "zod";
import { getCliSslConfig, loadCliEnv } from "./lib/mysql-cli.mjs";

loadCliEnv();

const contentDir = path.resolve(process.cwd(), "content/questions");
const datasetsDir = path.resolve(process.cwd(), "datasets");

const questionSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  topic: z.string().min(1),
  level: z.number().int().min(1).max(10),
  difficulty: z.enum(["easy", "medium", "hard"]),
  dataset: z.string().min(1),
  order: z.number().int(),
  descriptionMarkdown: z.string().min(1),
  starterQuery: z.string().min(1),
  referenceQuery: z.string().min(1),
  compare: z.object({
    columns: z.enum(["names", "positions"]).default("names"),
    rows: z.enum(["unordered", "ordered"]).default("unordered"),
    duplicates: z.enum(["multiset", "set"]).default("multiset"),
  }),
  planCheck: z
    .object({
      forbidFullTableScan: z.union([z.boolean(), z.array(z.string().min(1))]).optional(),
      allowedAccessTypes: z.record(z.string(), z.array(z.string().min(1))).optional(),
      requireIndexOn: z
        .record(z.string(), z.union([z.boolean(), z.string().min(1), z.array(z.string().min(1))]))
        .optional(),
      requireCoveringIndexOn: z.array(z.string().min(1)).optional(),
      forbidFilesort: z.boolean().optional(),
      forbidTemporaryTable: z.boolean().optional(),
      maxRowsExamined: z.number().int().positive().optional(),
    })
    .optional(),
  hints: z.array(z.string().min(1)).length(3),
  solutionExplanation: z.string().min(1),
  tags: z.array(z.string()).default([]),
});

function getAllQuestionFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir);
  const result = [];
  for (const f of files) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      result.push(...getAllQuestionFiles(full));
    } else if (f.endsWith(".json")) {
      result.push(full);
    }
  }
  return result;
}

async function validateContent() {
  const files = getAllQuestionFiles(contentDir);
  console.log(`Validating ${files.length} content files...`);

  if (files.length === 0) {
    console.log("No content files found yet. Validation passed.");
    return;
  }

  const slugs = new Set();
  const errors = [];
  const validQuestions = [];

  for (const file of files) {
    const rel = path.relative(process.cwd(), file);
    try {
      const json = JSON.parse(fs.readFileSync(file, "utf8"));
      const parsed = questionSchema.safeParse(json);
      if (!parsed.success) {
        errors.push(`${rel} schema error: ${JSON.stringify(parsed.error.issues)}`);
        continue;
      }

      const q = parsed.data;
      if (slugs.has(q.slug)) {
        errors.push(`${rel}: Duplicate slug '${q.slug}'`);
      }
      slugs.add(q.slug);

      // Check dataset folder exists
      const dsPath = path.join(datasetsDir, q.dataset);
      if (!fs.existsSync(dsPath)) {
        errors.push(`${rel}: Dataset '${q.dataset}' does not exist under datasets/`);
      }

      if (q.starterQuery.trim() === q.referenceQuery.trim()) {
        errors.push(`${rel}: starterQuery must differ from referenceQuery`);
      }

      const forbiddenDatePatterns = [/\bNOW\s*\(/i, /\bCURDATE\s*\(/i, /\bCURRENT_DATE\b/i, /\bRAND\s*\(/i, /\bUUID\s*\(/i];
      for (const pattern of forbiddenDatePatterns) {
        if (pattern.test(q.referenceQuery)) {
          errors.push(`${rel}: referenceQuery contains non-deterministic function matching ${pattern}`);
        }
      }

      for (const hint of q.hints) {
        if (hint.includes(q.referenceQuery.trim())) {
          errors.push(`${rel}: hint cannot contain full reference query`);
        }
      }
      if (q.descriptionMarkdown.includes(q.referenceQuery.trim())) {
        errors.push(`${rel}: description cannot contain full reference query`);
      }

      if (q.compare.rows === "ordered" && !/\bORDER\s+BY\b/i.test(q.referenceQuery)) {
        errors.push(`${rel}: compare.rows is 'ordered' but referenceQuery has no ORDER BY`);
      }

      if (/\bLIMIT\b/i.test(q.referenceQuery) && !/\bORDER\s+BY\b/i.test(q.referenceQuery)) {
        errors.push(`${rel}: referenceQuery uses LIMIT without ORDER BY`);
      }

      validQuestions.push({ rel, question: q });
    } catch (err) {
      errors.push(`${rel} parse error: ${err.message}`);
    }
  }

  // Database validation against real MySQL if database connection available
  const dbUser = process.env.MYSQL_JUDGE_PASSWORD
    ? process.env.MYSQL_JUDGE_USER || "quro_judge_user"
    : process.env.MYSQL_ADMIN_USER || "root";
  const dbPassword = process.env.MYSQL_JUDGE_PASSWORD || process.env.MYSQL_ADMIN_PASSWORD;
  if (dbPassword) {
    let conn;
    try {
      conn = await mysql.createConnection({
        host: process.env.MYSQL_HOST || "localhost",
        port: parseInt(process.env.MYSQL_PORT || "3306", 10),
        user: dbUser,
        password: dbPassword,
        timezone: "Z",
        charset: "utf8mb4",
        ssl: getCliSslConfig(),
      });

      console.log(`Testing reference queries on MySQL against sample, hidden1, and hidden2...`);

      for (const { rel, question: q } of validQuestions) {
        for (const variant of ["sample", "hidden1", "hidden2"]) {
          const schema = `ds_${q.dataset}_${variant}`;
          try {
            await conn.query(`USE ${schema}`);
            await conn.query(`SET SESSION max_execution_time = 5000`);
            await conn.query(`START TRANSACTION READ ONLY`);
            const [rows] = await conn.query(q.referenceQuery);

            if (variant === "sample" && q.planCheck) {
              const [explainRows] = await conn.query(`EXPLAIN FORMAT=JSON ${q.referenceQuery}`);
              const rawPlan = explainRows?.[0] ? Object.values(explainRows[0])[0] : null;
              if (typeof rawPlan !== "string") {
                errors.push(`${rel}: EXPLAIN FORMAT=JSON returned unexpected payload on ${schema}`);
              } else {
                const plan = JSON.parse(rawPlan);
                let hasFilesort = false;
                let hasTemporaryTable = false;
                const tables = [];
                const walk = (node) => {
                  if (Array.isArray(node)) { node.forEach(walk); return; }
                  if (!node || typeof node !== "object") return;
                  if (node.using_filesort === true) hasFilesort = true;
                  if (node.using_temporary_table === true) hasTemporaryTable = true;
                  if (node.table && typeof node.table === "object") {
                    if (node.table.using_temporary_table === true) hasTemporaryTable = true;
                    if (typeof node.table.table_name === "string") {
                      tables.push({
                        name: node.table.table_name.toLowerCase(),
                        accessType: String(node.table.access_type || "").toLowerCase(),
                        key: node.table.key ? String(node.table.key).toLowerCase() : null,
                        usingIndex: node.table.using_index === true,
                        rows: Number(node.table.rows_examined_per_scan || 0),
                      });
                    }
                  }
                  for (const [k, v] of Object.entries(node)) {
                    if (k === "table" && v && typeof v === "object") {
                      for (const sk of ["materialized_from_subquery", "attached_subqueries", "query_block"]) {
                        if (v[sk]) walk(v[sk]);
                      }
                      continue;
                    }
                    if (v && typeof v === "object") walk(v);
                  }
                };
                walk(plan);
                if (q.planCheck.forbidFilesort && hasFilesort) {
                  errors.push(`${rel}: referenceQuery triggered Using filesort on ${schema}`);
                }
                if (q.planCheck.forbidTemporaryTable && hasTemporaryTable) {
                  errors.push(`${rel}: referenceQuery triggered Using temporary on ${schema}`);
                }
                if (q.planCheck.forbidFullTableScan) {
                  const targets = Array.isArray(q.planCheck.forbidFullTableScan)
                    ? new Set(q.planCheck.forbidFullTableScan.map((t) => t.toLowerCase()))
                    : null;
                  for (const t of tables) {
                    if (t.accessType === "all" && (!targets || targets.has(t.name))) {
                      errors.push(`${rel}: referenceQuery performed full table scan on '${t.name}'`);
                    }
                  }
                }
                if (typeof q.planCheck.maxRowsExamined === "number") {
                  const totalRows = tables.reduce((s, t) => s + t.rows, 0);
                  if (totalRows > q.planCheck.maxRowsExamined) {
                    errors.push(`${rel}: referenceQuery examined ${totalRows} rows > ${q.planCheck.maxRowsExamined}`);
                  }
                }
              }
            }

            await conn.query(`ROLLBACK`);

            if (variant === "sample" && (!rows || rows.length === 0)) {
              errors.push(`${rel}: Reference query on ${schema} returned 0 rows (must return >= 1 sample row)`);
            }
          } catch (qErr) {
            await conn.query(`ROLLBACK`).catch(() => {});
            errors.push(`${rel} execution error on ${schema}: ${qErr.message}`);
          }
        }
      }
    } catch (dbErr) {
      errors.push(`MySQL connection failed during content validation: ${dbErr.message}`);
    } finally {
      if (conn) await conn.end().catch(() => {});
    }
  }

  if (errors.length > 0) {
    console.error("Content validation failed:");
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  console.log(`All ${files.length} questions validated successfully.`);
}

validateContent().catch((err) => {
  console.error(err);
  process.exit(1);
});
