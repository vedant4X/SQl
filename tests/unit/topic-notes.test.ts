import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getAllTopics } from "@/server/curriculum/catalog";
import { getNotes } from "@/server/notes/catalog";
import { conceptSchema, parseTree, readConcept } from "@/server/notes/topic-schema.mjs";
import { sampleSchema, samples } from "@/server/notes/samples.mjs";
import { entries, modules, adjacent } from "@/server/notes/topics";

describe("SQL topic notes", () => {
  it("preserves every existing URL and gives each new concept one file and one URL", () => {
    expect(modules).toHaveLength(16);
    expect(entries).toHaveLength(113);
    const old = getNotes().filter(note => note.slug.startsWith("sql-")).map(note => "/notes/" + note.slug);
    expect(entries.filter(entry => entry.existing).map(entry => entry.href).sort()).toEqual(old.sort());
    expect(new Set(entries.map(entry => entry.href)).size).toBe(entries.length);
    const files = readdirSync("content/topic-notes", { recursive: true, encoding: "utf8" })
      .filter(file => file.endsWith(".json") && file !== "tree.json")
      .map(file => file.replaceAll("\\", "/"));
    expect(files.sort()).toEqual(entries.map(entry => entry.file).filter(Boolean).sort());
    expect(files).toHaveLength(110);
  });

  it("rejects duplicate concepts and path traversal", () => {
    const chapter = modules[0];
    const group = chapter.subtopics[0];
    const item = group.concepts[0];
    const fixture = (slug: string) => [{ ...chapter, subtopics: [{ ...group, concepts: [item, { ...item, slug }] }] }];
    expect(() => parseTree(fixture(item.slug))).toThrow(/duplicate/i);
    expect(() => parseTree(fixture("../notes"))).toThrow();
  });

  it("checks every learning path, curriculum, interview pattern and adjacent pair", () => {
    const curriculum = new Set(getAllTopics().map(topic => topic.slug));
    const notes = new Set(getNotes().filter(note => note.slug.startsWith("iv-")).map(note => note.slug));
    const slugs = new Set(entries.map(entry => entry.slug));
    for (const chapter of modules) {
      expect(chapter.curriculum.every(slug => curriculum.has(slug))).toBe(true);
    }
    for (const [index, entry] of entries.entries()) {
      expect(adjacent(entry.slug)).toEqual({ previous: entries[index - 1], next: entries[index + 1] });
      if (entry.existing) continue;
      const note = readConcept(entry);
      expect(notes.has(note.pattern)).toBe(true);
      expect(note.related.length).toBeGreaterThan(0);
      const links = [...note.prerequisites, ...note.related];
      expect(new Set(links).size).toBe(links.length);
      expect(links.every(slug => slug !== entry.slug && slugs.has(slug))).toBe(true);
      expect(note.examples[0].query).not.toBe(note.examples[1].query);
    }
  });

  it("rejects writes, multiple statements, invented illustration output and malformed tables", () => {
    const note = readConcept(entries[0]);
    const sample = samples.collegedb.students;
    for (const query of ["DELETE FROM orders", "SELECT 1; SELECT 2", "SELECT 1 INTO OUTFILE 'x'", "WITH x AS (SELECT 1) UPDATE t SET x=1"]) {
      expect(sampleSchema.safeParse({ ...sample, input: query }).success).toBe(false);
      expect(conceptSchema.safeParse({ ...note, examples: [{ ...note.examples[0], query }, note.examples[1]] }).success).toBe(false);
    }
    const illustration = { kind: "illustration", sql: "CREATE TABLE scratch(id INT)", output: sample.before };
    expect(conceptSchema.safeParse({ ...note, illustration }).success).toBe(false);
    expect(sampleSchema.safeParse({ ...sample, before: { columns: ["x"], rows: [[1, 2]] } }).success).toBe(false);
    const pair = { ...note.examples[0], query: "SELECT s.name, c.title FROM students s, courses c" };
    expect(conceptSchema.safeParse({ ...note, examples: [pair, note.examples[1]] }).success).toBe(false);
    expect(conceptSchema.safeParse({
      ...note,
      examples: [{ ...pair, sources: ["students", "courses"] }, note.examples[1]],
    }).success).toBe(true);
    expect(conceptSchema.safeParse({ ...note, recall: [] }).success).toBe(false);
    expect(conceptSchema.safeParse({
      ...note,
      examples: [{ ...note.examples[0], sources: ["courses"] }, note.examples[1]],
    }).success).toBe(false);
  });
});
