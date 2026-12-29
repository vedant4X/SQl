import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { readQuery, sourceFields, validSources } from "./samples.mjs";

const text = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const named = z.object({ slug, title: text }).strict();
const concept = named.extend({ keywords: z.array(text).min(1).optional(), existing: z.literal(true).optional() });
const subtopic = named.extend({ concepts: z.array(concept).min(1) });
export const treeSchema = z.array(named.extend({
  summary: text,
  curriculum: z.array(slug).min(1),
  subtopics: z.array(subtopic).min(1),
})).min(1);

const table = z.object({
  columns: z.array(text).min(1),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))).min(1).max(5),
}).strict().refine(t => t.rows.every(row => row.length === t.columns.length), "Malformed output row");

const example = z.object({
  ...sourceFields,
  query: readQuery,
  output: table,
}).strict().refine(validSources, "List each source table used by this example");

export const conceptSchema = z.object({
  oneLine: text,
  explanation: z.array(text).min(2),
  syntax: text,
  examples: z.array(example).length(2),
  illustration: z.object({ kind: z.literal("illustration"), sql: text }).strict().optional(),
  edges: z.array(text).min(2),
  mistake: z.object({ wrong: text, fix: text }).strict(),
  mysql: text,
  interview: z.object({ question: text, answer: text }).strict(),
  recall: z.array(text).length(3),
  prerequisites: z.array(slug),
  related: z.array(slug),
  pattern: slug,
}).strict();

const root = path.resolve(process.cwd(), "content/topic-notes");

export function readTree() {
  return parseTree(JSON.parse(fs.readFileSync(path.join(root, "tree.json"), "utf8")));
}

export function parseTree(value) {
  const tree = treeSchema.parse(value);
  const slugs = new Set();
  const unique = (key) => {
    if (slugs.has(key)) throw new Error("Duplicate topic key: " + key);
    slugs.add(key);
  };
  for (const chapter of tree) {
    unique(chapter.slug);
    for (const group of chapter.subtopics) {
      unique(chapter.slug + "/" + group.slug);
      for (const item of group.concepts) unique(item.slug);
    }
  }
  return tree;
}

/** @param {import("zod").infer<typeof treeSchema>} tree */
export function getEntries(tree) {
  return tree.flatMap(chapter => chapter.subtopics.flatMap(group => group.concepts.map(item => {
    const branch = [chapter.slug, group.slug, item.slug].join("/");
    return {
      ...item,
      module: chapter.slug,
      subtopic: group.slug,
      href: item.existing ? "/notes/" + item.slug : "/notes/topics/" + branch,
      file: item.existing ? null : branch + ".json",
    };
  })));
}

export function readConcept(entry) {
  if (!entry.file) throw new Error("Expected a new topic file");
  return conceptSchema.parse(JSON.parse(fs.readFileSync(path.join(root, entry.file), "utf8")));
}
