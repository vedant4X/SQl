import { describe, it, expect } from "vitest";
import {
  getCurriculumLevels,
  getAllTopics,
  getTopic,
  getQuestion,
  getQuestionNumber,
  getSanitizedQuestion,
  getNextQuestionTarget,
} from "@/server/curriculum/catalog";

describe("Curriculum Catalog Unit Tests", () => {
  it("returns exactly 10 curriculum levels", () => {
    const levels = getCurriculumLevels();
    expect(levels).toHaveLength(10);
    levels.forEach((lvl, idx) => {
      expect(lvl.level).toBe(idx + 1);
      expect(lvl.title).toBeDefined();
      expect(lvl.subtitle).toBeDefined();
      expect(lvl.description).toBeDefined();
      expect(lvl.topicCount).toBeGreaterThanOrEqual(1);
    });
  });

  it("Level 1 has 120 questions across 3 topics", () => {
    const levels = getCurriculumLevels();
    const l1 = levels.find((l) => l.level === 1);
    expect(l1).toBeDefined();
    expect(l1?.questionCount).toBe(120);
    expect(l1?.topicCount).toBe(3);
  });

  it("Levels 2-10 each have 40 questions across 1 topic", () => {
    const levels = getCurriculumLevels();
    for (let lvl = 2; lvl <= 10; lvl++) {
      const entry = levels.find((l) => l.level === lvl);
      expect(entry).toBeDefined();
      expect(entry?.questionCount).toBe(40);
      expect(entry?.topicCount).toBe(1);
    }
  });

  it("getAllTopics returns all 12 topics (480 total questions) in correct order", () => {
    const topics = getAllTopics();
    expect(topics).toHaveLength(12);
    const slugs = topics.map((t) => t.slug);
    expect(slugs).toEqual([
      "select-basics",
      "where-filtering",
      "distinct",
      "ordering-pagination",
      "aggregation-grouping",
      "joins",
      "subqueries-exists",
      "ctes",
      "ranking-windows",
      "offset-aggregate-windows",
      "case-strings-dates",
      "query-optimization",
    ]);

    topics.forEach((t, idx) => {
      expect(t.questionCount).toBe(40);
      expect(t.level).toBe(idx < 3 ? 1 : idx - 1);
    });
  });

  it("getTopic returns topic metadata and question list for valid slug", () => {
    const data = getTopic("select-basics");
    expect(data).not.toBeNull();
    expect(data?.topic.slug).toBe("select-basics");
    expect(data?.topic.questionCount).toBe(40);
    expect(data?.questions).toHaveLength(40);

    // Verify ordering
    data?.questions.forEach((q, idx) => {
      expect(q.order).toBe(idx + 1);
      expect(q.slug).toBeDefined();
      expect(q.title).toBeDefined();
      expect(q.dataset).toBeDefined();
    });
  });

  it("getTopic returns null for nonexistent slug", () => {
    expect(getTopic("non-existent-topic")).toBeNull();
  });

  it("getQuestion returns full question details for internal server use", () => {
    const q = getQuestion("select-all-departments");
    expect(q).not.toBeNull();
    expect(q?.slug).toBe("select-all-departments");
    expect(q?.referenceQuery).toBeDefined();
    expect(q?.hints).toHaveLength(3);
    expect(q?.solutionExplanation).toBeDefined();
    expect(q?.dataset).toBe("employeedb");
  });

  it("getQuestion returns null for invalid slug", () => {
    expect(getQuestion("invalid-slug")).toBeNull();
  });

  it("getSanitizedQuestion NEVER leaks referenceQuery, hints, or solutionExplanation", () => {
    const sanitized = getSanitizedQuestion("select-all-departments");
    expect(sanitized).not.toBeNull();
    expect(sanitized?.slug).toBe("select-all-departments");
    const raw = sanitized as unknown as Record<string, unknown>;
    expect(raw.referenceQuery).toBeUndefined();
    expect(raw.hints).toBeUndefined();
    expect(raw.solutionExplanation).toBeUndefined();
    expect(sanitized?.hintCount).toBe(3);
    expect(sanitized?.starterQuery).toBeDefined();
    expect(sanitized?.descriptionMarkdown).toBeDefined();
  });

  it("getQuestionNumber assigns unique sequential numbers 1..480 across all topics", () => {
    const topics = getAllTopics();
    let expected = 1;
    const seen = new Set<number>();

    for (const topic of topics) {
      const topicData = getTopic(topic.slug);
      expect(topicData).not.toBeNull();
      for (const q of topicData!.questions) {
        expect(q.problemNumber).toBe(expected);
        expect(getQuestionNumber(q.slug)).toBe(expected);
        expect(seen.has(q.problemNumber)).toBe(false);
        seen.add(q.problemNumber);
        expected += 1;
      }
    }

    expect(expected - 1).toBe(480);
    expect(getQuestionNumber("non-existent-question")).toBeNull();
  });

  it("getNextQuestionTarget walks in-topic order, rolls across topics, and returns null at curriculum end", () => {
    const topic1 = getTopic("select-basics");
    const topic2 = getTopic("where-filtering");
    expect(topic1).not.toBeNull();
    expect(topic2).not.toBeNull();

    // Within same topic
    const first = topic1!.questions[0];
    const second = topic1!.questions[1];
    const nextWithinTopic = getNextQuestionTarget(first.slug);
    expect(nextWithinTopic).toEqual({
      slug: second.slug,
      title: second.title,
      problemNumber: 2,
      topicSlug: "select-basics",
      topicTitle: topic1!.topic.title,
    });

    // Cross-topic rollover from last question of topic 1 to first question of topic 2
    const lastOfTopic1 = topic1!.questions[topic1!.questions.length - 1];
    const firstOfTopic2 = topic2!.questions[0];
    const crossTopic = getNextQuestionTarget(lastOfTopic1.slug);
    expect(crossTopic).toEqual({
      slug: firstOfTopic2.slug,
      title: firstOfTopic2.title,
      problemNumber: 41,
      topicSlug: "where-filtering",
      topicTitle: topic2!.topic.title,
    });

    // Terminal question returns null
    const allTopics = getAllTopics();
    const lastTopic = getTopic(allTopics[allTopics.length - 1].slug);
    expect(lastTopic).not.toBeNull();
    const veryLastQuestion = lastTopic!.questions[lastTopic!.questions.length - 1];
    expect(getNextQuestionTarget(veryLastQuestion.slug)).toBeNull();
    expect(getNextQuestionTarget("non-existent-question")).toBeNull();

    // Zero private fields leaked
    const raw = nextWithinTopic as unknown as Record<string, unknown>;
    expect(raw.referenceQuery).toBeUndefined();
    expect(raw.hints).toBeUndefined();
    expect(raw.solutionExplanation).toBeUndefined();
  });
});
