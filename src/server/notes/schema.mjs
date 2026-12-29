import { z } from "zod";
import { sourceFields, validSources } from "./samples.mjs";

const prose = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const cell = z.union([z.string(), z.number(), z.null()]);
const table = z.object({
  columns: z.array(prose).min(1),
  rows: z.array(z.array(cell)).min(1).max(5),
}).strict().refine(
  ({ columns, rows }) => rows.every((row) => row.length === columns.length),
  { message: "Every row must match the table columns", path: ["rows"] }
);

export const noteSchema = z.object({
  slug,
  title: prose,
  pattern: prose,
  oneLine: prose,
  signals: z.array(prose).min(2).max(4),
  template: prose,
  example: z.object({
    ...sourceFields,
    query: prose,
    output: table,
  }).strict().refine(validSources, "Invalid example sources"),
  steps: z.array(prose).min(2).max(6),
  traps: z.array(z.object({ wrong: prose, fix: prose }).strict()).min(2).max(3),
  interview: prose,
  recall: z.array(prose).length(3),
  questions: z.array(slug).min(1).refine((links) => new Set(links).size === links.length, "Duplicate question link"),
}).strict();
