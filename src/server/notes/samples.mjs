import { z } from "zod";
import published from "../../../content/note-samples.json" with { type: "json" };

const text = z.string().trim().min(1);
const identifier = z.string().regex(/^[a-z][a-z0-9_]*$/);
const table = z.object({
  columns: z.array(identifier).min(1),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))).min(1).max(5),
}).strict();

export const readQuery = text.regex(/^(SELECT|WITH)\s/i).refine(sql => !/[;][\s\S]*\S|\/\*|\b(?:INTO|FOR UPDATE|FOR SHARE|SLEEP|LOAD_FILE|BENCHMARK|GET_LOCK|RELEASE_LOCK|LOCK|INSERT|REPLACE|DELETE|DROP|CREATE|TRUNCATE|ALTER|UPDATE|CALL)\b|@/i.test(sql), "Only a single read-only query is allowed");

export const sampleSchema = z.object({
  description: text,
  fields: z.array(z.object({
    name: identifier,
    type: text,
    meaning: text,
    primary: z.boolean(),
  }).strict()).min(1),
  input: readQuery,
  before: table,
}).strict().refine(({ fields, before }) =>
  fields.length === before.columns.length &&
  fields.every((f, i) => f.name === before.columns[i]) &&
  before.rows.every(row => row.length === fields.length),
"Schema and rows must match the source columns");

export const samples = z.record(identifier, z.record(identifier, sampleSchema)).parse(published);

export const sourceFields = {
  dataset: identifier,
  sources: z.array(identifier).min(1),
  question: text,
  why: text,
};

// Track top-level FROM lists separately inside each subquery. This checks display
// coverage for the curated examples; MySQL validates the queries themselves.
function sourceNames(query) {
  const tokens = query.match(/--[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\.|[^'\\])*'|"(?:\"\"|\\.|[^"\\])*"|\x60(?:\x60\x60|[^\x60])+\x60|[a-z_][a-z0-9_]*|[(),.]/gi) ?? [];
  const words = tokens.filter(word => !/^(?:--|#|\/\*)/.test(word));
  const cteNames = new Set();
  const clauses = new Set(["WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "WINDOW", "UNION", "INTERSECT", "EXCEPT"]);
  const scopes = [{ select: false, from: false }];
  const names = new Set();
  const unquote = name => name.replace(/^\x60|\x60$/g, "").toLowerCase();

  for (let index = 0; index < words.length; index++) {
    const word = words[index].toUpperCase();
    const scope = scopes.at(-1);
    if (word === "(") {
      scopes.push({ select: false, from: false });
    } else if (word === ")") {
      if (scopes.length === 1) return [];
      scopes.pop();
    } else if (word === "SELECT") {
      scope.select = true;
      scope.from = false;
    } else if (clauses.has(word)) {
      scope.from = false;
    } else if (word === "AS" && words[index + 1] === "(" && /^(SELECT|WITH)$/i.test(words[index + 2] ?? "")) {
      const previous = words[index - 1];
      const declaration = previous === ")" ? words[words.lastIndexOf("(", index - 1) - 1] : previous;
      if (declaration) cteNames.add(unquote(declaration));
    } else if ((word === "FROM" && scope.select) || word === "JOIN" || (word === "," && scope.from)) {
      scope.from = true;
      const offset = /^LATERAL$/i.test(words[index + 1] ?? "") ? 2 : 1;
      const name = words[index + offset];
      if (name && name !== "(") {
        const table = words[index + offset + 1] === "." ? words[index + offset + 2] : name;
        if (table) names.add(unquote(table));
      }
    }
  }

  if (scopes.length !== 1) return [];
  return [...names].filter(name => !cteNames.has(name));
}

export function validSources({ dataset, sources, query }) {
  const tables = samples[dataset];
  if (!tables || new Set(sources).size !== sources.length) return false;
  const used = sourceNames(query);
  return used.length === sources.length && used.every(name => sources.includes(name) && Object.hasOwn(tables, name));
}
