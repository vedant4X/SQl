import { describe, expect, it } from "vitest";
import patterns from "@/config/interview-patterns.json";
import {
  getAllTopics,
  getCurriculumLevels,
  getInterviewQuestions,
  getNextQuestionTarget,
  getQuestion,
  getQuestionNumber,
  getSanitizedQuestion,
  getTopic,
} from "@/server/curriculum/catalog";
import { getNotes } from "@/server/notes/catalog";
import { noteSchema } from "@/server/notes/schema.mjs";
import shortcuts from "../fixtures/interview-shortcuts.json";

describe("Interview and Notes catalog", () => {
  const questions = getInterviewQuestions();

  it("keeps the 480 curriculum questions in 12 topics and 120 in level one", () => {
    const topics = getAllTopics();
    expect(topics).toHaveLength(12);
    expect(topics.reduce((sum, topic) => sum + topic.questionCount, 0)).toBe(480);
    expect(getCurriculumLevels()[0].questionCount).toBe(120);
    const curriculumSlugs = new Set(topics.flatMap((topic) => getTopic(topic.slug)!.questions.map((q) => q.slug)));
    expect(questions.every((q) => !curriculumSlugs.has(q.slug) && getQuestionNumber(q.slug) === null)).toBe(true);
    expect(getTopic("iv-nth-highest")).toBeNull();
  });

  it("has 36 unique ordered questions, one per pattern at each level", () => {
    expect(questions).toHaveLength(36);
    expect(new Set(questions.map((q) => q.slug)).size).toBe(36);
    expect(questions.map((q) => q.order)).toEqual(Array.from({ length: 36 }, (_, index) => index + 1));
    expect(Object.keys(shortcuts).sort()).toEqual(questions.map((q) => q.slug).sort());
    for (const [index, difficulty] of ["easy", "medium", "hard"].entries()) {
      const level = questions.filter((q) => q.level === index + 1);
      expect(level).toHaveLength(12);
      expect(level.every((q) => q.difficulty === difficulty)).toBe(true);
    }
    for (const pattern of Object.keys(patterns)) {
      expect(questions.filter((q) => q.topic === pattern).map((q) => q.level)).toEqual([1, 2, 3]);
    }
  });

  it("resolves interview questions and advances through interview levels without leaking gated content", () => {
    for (const [index, item] of questions.entries()) {
      expect(getQuestion(item.slug)?.hints).toHaveLength(3);
      const question = getSanitizedQuestion(item.slug);
      expect(question).toMatchObject({ slug: item.slug, problemNumber: item.order });
      expect(question).not.toHaveProperty("referenceQuery");
      expect(question).not.toHaveProperty("hints");
      expect(question).not.toHaveProperty("solutionExplanation");
      expect(getNextQuestionTarget(item.slug)?.slug).toBe(questions[index + 1]?.slug);
    }
    expect(getNextQuestionTarget("select-all-departments")?.slug).toBe("select-employee-names");
    expect(getQuestion("iv-missing")).toBeNull();
  });

  it("loads 15 structured notes with valid interview links and bounded table output", () => {
    const notes = getNotes();
    expect(notes).toHaveLength(15);
    expect(new Set(notes.map((note) => note.slug)).size).toBe(15);
    for (const note of notes) {
      expect(noteSchema.safeParse(note).success).toBe(true);
      expect(note.questions.every((slug) => questions.some((q) => q.slug === slug))).toBe(true);
      if (Object.hasOwn(patterns, note.slug)) {
        expect(note.questions.sort()).toEqual(questions.filter((q) => q.topic === note.slug).map((q) => q.slug).sort());
      }
    }
    const note = notes[0];
    expect(noteSchema.safeParse({ ...note, recall: [] }).success).toBe(false);
    expect(noteSchema.safeParse({
      ...note,
      example: { ...note.example, output: { columns: ["a", "b"], rows: [[1]] } },
    }).success).toBe(false);
  });
});
