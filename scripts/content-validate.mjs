import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { z } from "zod";
import { getCliSslConfig, loadCliEnv } from "./lib/mysql-cli.mjs";
import { readTree, getEntries, readConcept } from "../src/server/notes/topic-schema.mjs";
import { samples } from "../src/server/notes/samples.mjs";
import { noteSchema } from "../src/server/notes/schema.mjs";

loadCliEnv();

const contentDir = path.resolve(process.cwd(), "content/questions");
const interviewDir = path.resolve(process.cwd(), "content/interview");
const notesDir = path.resolve(process.cwd(), "content/notes");
const patterns = Object.keys(JSON.parse(fs.readFileSync("src/config/interview-patterns.json", "utf8")));
const coreNotes = ["sql-execution-order", "sql-join-types", "sql-indexes-explain"];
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
  const curriculumFiles = getAllQuestionFiles(contentDir);
  const interviewFiles = getAllQuestionFiles(interviewDir);
  const noteFiles = getAllQuestionFiles(notesDir);
  const files = [...curriculumFiles, ...interviewFiles];
  console.log("Validating " + curriculumFiles.length + " curriculum questions, " +
    interviewFiles.length + " interview questions and " + noteFiles.length + " notes...");

  const slugs = new Set();
  const errors = [];
  const validQuestions = [];
  const interview = new Map();
  const validNotes = [];
  const noteSlugs = new Set();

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

      if (file.startsWith(interviewDir + path.sep)) {
        const [folder, filename] = path.relative(interviewDir, file).split(path.sep);
        const difficulty = ["easy", "medium", "hard"][q.level - 1];
        if (!patterns.includes(folder) || q.topic !== folder || filename !== q.slug + ".json" ||
            path.dirname(file) !== path.join(interviewDir, folder) || !/^iv-[a-z0-9-]+$/.test(q.slug) ||
            q.slug.length > 64 || q.difficulty !== difficulty || Math.ceil(q.order / 12) !== q.level) {
          errors.push(rel + ": Invalid interview pattern, slug, level, difficulty or order");
        }
        interview.set(q.slug, q);
      } else if (q.slug.startsWith("iv-")) {
        errors.push(rel + ": The iv- prefix is reserved for interview questions");
      }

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

  const interviewQuestions = [...interview.values()];
  const orders = new Set(interviewQuestions.map((q) => q.order));
  if (interviewQuestions.length !== 36 || orders.size !== 36 ||
      Array.from({ length: 36 }, (_, index) => index + 1).some((order) => !orders.has(order))) {
    errors.push("Interview must have 36 questions with unique orders from 1 to 36");
  }
  for (const pattern of patterns) {
    for (const level of [1, 2, 3]) {
      if (interviewQuestions.filter((q) => q.topic === pattern && q.level === level).length !== 1) {
        errors.push(pattern + ": Expected one interview question at level " + level);
      }
    }
  }

  for (const file of noteFiles) {
    const rel = path.relative(process.cwd(), file);
    try {
      const note = noteSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
      if (file !== path.join(notesDir, note.slug + ".json") || noteSlugs.has(note.slug)) {
        errors.push(rel + ": Invalid or duplicate note path");
      }
      noteSlugs.add(note.slug);
      if (!fs.existsSync(path.join(datasetsDir, note.example.dataset, "schema.sql"))) {
        errors.push(rel + ": Example dataset does not exist");
      }
      if (!/^(?:(?:EXPLAIN\s+)?SELECT|WITH)\b/i.test(note.example.query)) {
        errors.push(rel + ": Example must be a read-only query or EXPLAIN");
      }
      for (const slug of note.questions) {
        if (!interview.has(slug)) errors.push(rel + ": Unknown interview link " + slug);
      }
      if (patterns.includes(note.slug)) {
        const expected = interviewQuestions.filter((q) => q.topic === note.slug);
        if (note.questions.length !== expected.length || expected.some((q) => !note.questions.includes(q.slug))) {
          errors.push(rel + ": Link every question for this pattern");
        }
      }
      validNotes.push({ rel, note });
    } catch (err) {
      errors.push(rel + ": " + err.message);
    }
  }
  const tree = readTree();
  const entries = getEntries(tree);
  const topicDir = path.resolve("content/topic-notes");
  const paths = new Set(getAllQuestionFiles(topicDir).map(file => path.relative(topicDir, file).split(path.sep).join("/")));
  paths.delete("tree.json");
  const topicSlugs = new Set(entries.map(entry => entry.slug));
  const curriculum = new Set(validQuestions.map(({ question }) => question.topic));
  for (const chapter of tree) {
    for (const slug of chapter.curriculum) {
      if (!curriculum.has(slug) || !fs.existsSync(path.join(contentDir, slug))) errors.push("Unknown curriculum topic " + slug);
    }
  }
  const linkedCore = new Set(entries.filter(entry => entry.existing).map(entry => entry.slug));
  for (const slug of coreNotes) {
    if (!linkedCore.has(slug)) errors.push("Missing core topic link " + slug);
  }
  const topicExamples = [];
  for (const [dataset, tables] of Object.entries(samples)) {
    for (const [name, sample] of Object.entries(tables)) {
      if (!fs.existsSync(path.join(datasetsDir, dataset, "schema.sql"))) errors.push("Unknown sample dataset " + dataset);
      topicExamples.push({
        rel: "content/note-samples.json " + dataset + "." + name,
        example: { dataset, query: sample.input, output: sample.before },
        source: { name, fields: sample.fields },
      });
    }
  }
  for (const entry of entries) {
    if (entry.existing) {
      if (!coreNotes.includes(entry.slug) || !noteSlugs.has(entry.slug)) errors.push("Invalid core link " + entry.slug);
      continue;
    }
    const rel = "content/topic-notes/" + entry.file;
    if (!paths.delete(entry.file) || noteSlugs.has(entry.slug)) {
      errors.push(rel + ": Missing or duplicate concept");
      continue;
    }
    try {
      const note = readConcept(entry);
      if (!patterns.includes(note.pattern) || !noteSlugs.has(note.pattern)) errors.push(rel + ": Unknown pattern");
      const links = [...note.prerequisites, ...note.related];
      if (new Set(links).size !== links.length || links.some(slug => slug === entry.slug || !topicSlugs.has(slug))) {
        errors.push(rel + ": Invalid concept links");
      }
      if (note.examples[0].query === note.examples[1].query) errors.push(rel + ": Repeated example");
      for (const example of note.examples) {
        if (!fs.existsSync(path.join(datasetsDir, example.dataset, "schema.sql"))) errors.push(rel + ": Unknown dataset");
        topicExamples.push({ rel, example });
      }
    } catch (err) {
      errors.push(rel + ": " + err.message);
    }
  }
  for (const file of paths) errors.push("Unlisted concept file " + file);

  const expectedNotes = [...patterns, ...coreNotes];
  if (noteSlugs.size !== expectedNotes.length || expectedNotes.some((slug) => !noteSlugs.has(slug))) {
    errors.push("Expected one note per interview pattern and three core notes");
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
        dateStrings: true,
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
      console.log("Testing " + validNotes.length + " note examples on MySQL sample datasets...");
      const [[version]] = await conn.query("SELECT VERSION() AS version");
      console.log("MySQL " + version.version + " reference checks completed.");
      console.log("Checking " + topicExamples.length + " topic examples on MySQL sample datasets...");
      const examples = validNotes.map(({ rel, note }) => ({ rel, example: note.example }));
      for (const { rel, example, source } of [...examples, ...topicExamples]) {
        try {
          await conn.query("USE ??", ["ds_" + example.dataset + "_sample"]);
          if (source) {
            const [columns] = await conn.query("SHOW COLUMNS FROM ??", [source.name]);
            const published = source.fields.map(field => [field.name, field.type, field.primary]);
            const actual = columns.map(field => [field.Field, field.Type.toUpperCase(), field.Key === "PRI"]);
            if (JSON.stringify(actual) !== JSON.stringify(published)) errors.push(rel + ": Source schema differs from MySQL");
          }
          await conn.query("SET SESSION max_execution_time = 5000");
          await conn.query("START TRANSACTION READ ONLY");
          const [rows, fields] = await conn.query({ sql: example.query, rowsAsArray: true });
          await conn.query("ROLLBACK");

          const normalize = (values) => values.map((value) => value == null ? null : String(value));
          const columns = fields.map((field) => field.name);
          const actual = rows.slice(0, 5).map(normalize);
          const expected = example.output;
          if (((source || rel.startsWith("content/topic-notes/")) && rows.length !== expected.rows.length) ||
              JSON.stringify(columns) !== JSON.stringify(expected.columns) ||
              JSON.stringify(actual) !== JSON.stringify(expected.rows.map(normalize))) {
            errors.push(rel + ": Worked example differs from the published sample output");
          }
        } catch (err) {
          await conn.query("ROLLBACK").catch(() => {});
          errors.push(rel + ": Note example execution error: " + err.message);
        }
      }
    } catch (dbErr) {
      errors.push(`MySQL connection failed during content validation: ${dbErr.message}`);
    } finally {
      if (conn) await conn.end().catch(() => {});
    }
  } else {
    console.log("MySQL validation not verified: no database password configured.");
  }

  if (errors.length > 0) {
    console.error("Content validation failed:");
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  console.log("All " + files.length + " questions and " + validNotes.length + " notes passed validation.");
}

validateContent().catch((err) => {
  console.error(err);
  process.exit(1);
});
