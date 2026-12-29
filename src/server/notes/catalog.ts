import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { noteSchema } from "./schema.mjs";

type Note = z.infer<typeof noteSchema>;
const notesDir = path.resolve(process.cwd(), "content/notes");

export function getNotes(): Note[] {
  return fs.readdirSync(notesDir)
    .filter((file) => file.endsWith(".json"))
    .map((file) => noteSchema.parse(JSON.parse(fs.readFileSync(path.join(notesDir, file), "utf8"))))
    .sort((a, b) => a.title.localeCompare(b.title));
}
