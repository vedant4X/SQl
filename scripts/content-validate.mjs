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
