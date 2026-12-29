import fs from "node:fs";
import path from "node:path";
import interviewPatterns from "@/config/interview-patterns.json";

export interface CurriculumLevelMeta {
  level: number;
  title: string;
  subtitle: string;
  description: string;
  topicCount: number;
  questionCount: number;
}

export interface TopicMeta {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level: number;
  order: number;
  icon: string;
  questionCount: number;
}

export interface QuestionSummary {
  slug: string;
  title: string;
  topic: string;
  level: number;
  difficulty: "easy" | "medium" | "hard";
  dataset: string;
  order: number;
  problemNumber: number;
  status: "attempted" | "solved" | null;
}

export interface QuestionCompareOptions {
  columns: "names" | "positions";
  rows: "unordered" | "ordered";
  duplicates: "multiset" | "set";
}

import type { PlanCheckOptions } from "@/server/judge/explain";

export interface QuestionFull {
  slug: string;
  title: string;
  topic: string;
  level: number;
  difficulty: "easy" | "medium" | "hard";
  dataset: string;
  order: number;
  descriptionMarkdown: string;
  starterQuery: string;
  referenceQuery: string;
  compare: QuestionCompareOptions;
  planCheck?: PlanCheckOptions;
  hints: [string, string, string];
  solutionExplanation: string;
  tags: string[];
}

export type Question = QuestionFull;

export interface NextQuestionRef {
  slug: string;
  title: string;
  problemNumber: number;
  topicSlug: string;
  topicTitle: string;
}

export interface QuestionPublic {
  slug: string;
  title: string;
  topic: string;
  level: number;
  difficulty: "easy" | "medium" | "hard";
  dataset: string;
  order: number;
  problemNumber: number;
  descriptionMarkdown: string;
  starterQuery: string;
  compare: {
    columns: "names" | "positions";
    rows: "unordered" | "ordered";
  };
  tags: string[];
  hintCount: number;
  userProgress?: {
    status: "attempted" | "solved";
    attempts: number;
    hintsUsed: number;
    solutionViewed: boolean;
    bestRuntimeMs: number | null;
  } | null;
}

const LEVEL_DEFINITIONS: Array<Omit<CurriculumLevelMeta, "topicCount" | "questionCount">> = [
  {
    level: 1,
    title: "SQL Fundamentals",
    subtitle: "Basic Retrieval, Filtering & Projections",
    description: "Master column projections, row filtering predicates, boolean operators, calculations, and distinct deduplication.",
  },
  {
    level: 2,
    title: "Ordering & Pagination",
    subtitle: "ORDER BY & LIMIT / OFFSET",
    description: "Sort ascending/descending data, enforce deterministic tiebreakers, and paginate query results.",
  },
  {
    level: 3,
    title: "Aggregations & Grouping",
    subtitle: "GROUP BY, HAVING & Summary Functions",
    description: "Compute summary statistics using COUNT, SUM, AVG, MIN, MAX, and filter grouped records using HAVING.",
  },
  {
    level: 4,
    title: "Relational Joins",
    subtitle: "INNER, LEFT, RIGHT & Cross Joins",
    description: "Combine multiple tables across primary and foreign keys to model complex real-world relationships.",
  },
  {
    level: 5,
    title: "Subqueries & Expressions",
    subtitle: "Scalar, Correlated & EXISTS Queries",
    description: "Nest queries inside SELECT, WHERE, and FROM clauses to execute multi-stage relational logic.",
  },
  {
    level: 6,
    title: "Common Table Expressions",
    subtitle: "WITH Clauses & Modular Queries",
    description: "Structure readable, modular SQL logic with non-recursive and chained CTE declarations.",
  },
  {
    level: 7,
    title: "Ranking Window Functions",
    subtitle: "ROW_NUMBER, RANK, DENSE_RANK & NTILE",
    description: "Compute row rankings, partitions, and percentiles across segmented dataset windows without collapsing rows.",
  },
  {
    level: 8,
    title: "Offset & Aggregate Windows",
    subtitle: "LEAD, LAG & Moving Averages",
    description: "Analyze sequential records, time-series shifts, delta comparisons, and rolling aggregations.",
  },
  {
    level: 9,
    title: "Advanced Data Manipulation",
    subtitle: "Conditional Expressions, Strings & Dates",
    description: "Handle complex CASE WHEN expressions, date arithmetic, timestamp formatting, and text extraction.",
  },
  {
    level: 10,
    title: "Performance & Optimizations",
    subtitle: "Query Plans, Indexes & Tuning",
    description: "Analyze EXPLAIN execution plans, understand index usage, avoid full table scans, and optimize query cost.",
  },
];

const KNOWN_TOPICS: Record<string, Omit<TopicMeta, "questionCount">> = {
  "select-basics": {
    slug: "select-basics",
    title: "SQL & SELECT Basics",
    subtitle: "Projections & Basic Queries",
    description: "Master column projections, table retrieval, arithmetic expressions, and column aliases.",
    level: 1,
    order: 1,
    icon: "Database",
  },
  "where-filtering": {
    slug: "where-filtering",
    title: "WHERE & Logical Operators",
    subtitle: "Row Filtering & Predicates",
    description: "Filter relational rows using comparison operators, compound boolean logic, pattern matching, and null checks.",
    level: 1,
    order: 2,
    icon: "SlidersHorizontal",
  },
  distinct: {
    slug: "distinct",
    title: "DISTINCT Deduplication",
    subtitle: "Unique Value Projections",
    description: "Eliminate duplicate rows, evaluate multi-column uniqueness, and extract distinct categorical dimensions.",
    level: 1,
    order: 3,
    icon: "Filter",
  },
  "ordering-pagination": {
    slug: "ordering-pagination",
    title: "Ordering and Pagination",
    subtitle: "ORDER BY, Ties & LIMIT / OFFSET",
    description: "Sort ascending and descending result sets, enforce multi-column deterministic tiebreakers, and slice pages with LIMIT and OFFSET.",
    level: 2,
    order: 4,
    icon: "ArrowUpDown",
  },
  "aggregation-grouping": {
    slug: "aggregation-grouping",
    title: "Aggregation and Grouping",
    subtitle: "GROUP BY, HAVING & Summary Aggregates",
    description: "Summarize datasets with COUNT, SUM, AVG, MIN, and MAX, segment groups accurately, and filter post-aggregation results with HAVING.",
    level: 3,
    order: 5,
    icon: "BarChart3",
  },
  joins: {
    slug: "joins",
    title: "Relational Joins",
    subtitle: "INNER, LEFT, RIGHT, Self & Cross Joins",
    description: "Combine normalized tables across foreign keys, preserve unmatched entities with outer joins, and compare rows via self-joins.",
    level: 4,
    order: 6,
    icon: "GitMerge",
  },
  "subqueries-exists": {
    slug: "subqueries-exists",
    title: "Subqueries and EXISTS",
    subtitle: "Scalar, Correlated, IN & Semi-Joins",
    description: "Write scalar, multi-row, derived-table, and correlated subqueries with EXISTS / NOT EXISTS while handling NULL semantics safely.",
    level: 5,
    order: 7,
    icon: "Layers",
  },
  ctes: {
    slug: "ctes",
    title: "Common Table Expressions",
    subtitle: "WITH Clauses, Chained & Recursive CTEs",
    description: "Break down multi-step relational problems using readable single, chained, and bounded recursive CTE pipelines.",
    level: 6,
    order: 8,
    icon: "Workflow",
  },
  "ranking-windows": {
    slug: "ranking-windows",
    title: "Ranking Window Functions",
    subtitle: "ROW_NUMBER, RANK, DENSE_RANK & NTILE",
    description: "Assign row numbers, handle dense vs sparse ranking ties, partition top-N-per-group leaderboards, and bucket records into quartiles.",
    level: 7,
    order: 9,
    icon: "Trophy",
  },
  "offset-aggregate-windows": {
    slug: "offset-aggregate-windows",
    title: "Offset and Aggregate Windows",
    subtitle: "LAG, LEAD, Running Totals & Frames",
    description: "Compare consecutive events with LAG/LEAD, compute cumulative totals, moving averages, and custom ROWS/RANGE window frames.",
    level: 8,
    order: 10,
    icon: "TrendingUp",
  },
  "case-strings-dates": {
    slug: "case-strings-dates",
    title: "CASE, Strings and Dates",
    subtitle: "Conditional Buckets, Text & Calendar Math",
    description: "Build conditional pivoting with CASE WHEN, normalize text values, and calculate date intervals cleanly across datasets.",
    level: 9,
    order: 11,
    icon: "Calendar",
  },
  "query-optimization": {
    slug: "query-optimization",
    title: "Query Optimization",
    subtitle: "SARGable Predicates & Anti-Pattern Rewrites",
    description: "Refactor non-SARGable filters, redundant sorts, nullable NOT IN pitfalls, and correlated subqueries into clean, equivalent SQL.",
    level: 10,
    order: 12,
    icon: "Zap",
  },
};

const contentDir = path.resolve(process.cwd(), "content/questions");
const interviewDir = path.resolve(process.cwd(), "content/interview");

// Cache question slug -> topic folder lookup
let questionTopicIndex: Map<string, string> | null = null;
// Cache question slug -> deterministic global 1-based curriculum number
let questionNumberIndex: Map<string, number> | null = null;

function buildQuestionIndex(): Map<string, string> {
  if (questionTopicIndex) return questionTopicIndex;
  const index = new Map<string, string>();
  if (!fs.existsSync(contentDir)) return index;

  const topics = fs.readdirSync(contentDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const t of topics) {
    const tDir = path.join(contentDir, t);
    const files = fs.readdirSync(tDir).filter((f) => f.endsWith(".json"));
    for (const f of files) {
      const slug = f.replace(/\.json$/, "");
      index.set(slug, t);
    }
  }

  questionTopicIndex = index;
  return index;
}

function buildQuestionNumberIndex(): Map<string, number> {
  if (questionNumberIndex) return questionNumberIndex;
  const numbers = new Map<string, number>();
  if (!fs.existsSync(contentDir)) return numbers;

  const topicDirs = fs.readdirSync(contentDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => {
      const orderA = KNOWN_TOPICS[a]?.order ?? 99;
      const orderB = KNOWN_TOPICS[b]?.order ?? 99;
      return orderA !== orderB ? orderA - orderB : a.localeCompare(b);
    });

  let counter = 1;
  for (const dir of topicDirs) {
    const topicPath = path.join(contentDir, dir);
    const files = fs.readdirSync(topicPath).filter((f) => f.endsWith(".json"));
    const items: Array<{ slug: string; order: number }> = [];
    for (const f of files) {
      try {
        const raw = fs.readFileSync(path.join(topicPath, f), "utf8");
        const json = JSON.parse(raw);
        if (typeof json.slug === "string") {
          items.push({ slug: json.slug, order: Number(json.order || 0) });
        }
      } catch {
        // Ignore invalid files
      }
    }
    items.sort((a, b) => a.order - b.order);
    for (const item of items) {
      numbers.set(item.slug, counter++);
    }
  }

  questionNumberIndex = numbers;
  return numbers;
}

export function getQuestionNumber(slug: string): number | null {
  return buildQuestionNumberIndex().get(slug) ?? null;
}

export function getCurriculumLevels(): CurriculumLevelMeta[] {
  const countsByLevel = new Map<number, { topics: Set<string>; questions: number }>();
  for (let l = 1; l <= 10; l++) {
    countsByLevel.set(l, { topics: new Set(), questions: 0 });
  }

  if (fs.existsSync(contentDir)) {
    const topicDirs = fs.readdirSync(contentDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    for (const topic of topicDirs) {
      const topicPath = path.join(contentDir, topic);
      const questionFiles = fs.readdirSync(topicPath).filter((f) => f.endsWith(".json"));
      const meta = KNOWN_TOPICS[topic];
      const level = meta ? meta.level : 1;

      const entry = countsByLevel.get(level)!;
      entry.topics.add(topic);
      entry.questions += questionFiles.length;
    }
  }

  return LEVEL_DEFINITIONS.map((def) => {
    const data = countsByLevel.get(def.level) || { topics: new Set(), questions: 0 };
    return {
      level: def.level,
      title: def.title,
      subtitle: def.subtitle,
      description: def.description,
      topicCount: data.topics.size,
      questionCount: data.questions,
    };
  });
}

export function getAllTopics(): TopicMeta[] {
  const topics: TopicMeta[] = [];
  if (!fs.existsSync(contentDir)) return topics;

  const topicDirs = fs.readdirSync(contentDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const dir of topicDirs) {
    const meta = KNOWN_TOPICS[dir] || {
      slug: dir,
      title: dir.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      subtitle: "SQL Practice Topic",
      description: `Practice problems for ${dir}`,
      level: 1,
      order: 99,
      icon: "Layers",
    };

    const topicPath = path.join(contentDir, dir);
    const questionFiles = fs.readdirSync(topicPath).filter((f) => f.endsWith(".json"));

    topics.push({
      ...meta,
      questionCount: questionFiles.length,
    });
  }

  return topics.sort((a, b) => a.order - b.order);
}

export function getTopic(topicSlug: string): { topic: TopicMeta; questions: Array<Omit<QuestionSummary, "status">> } | null {
  if (!/^[a-z0-9-]+$/.test(topicSlug)) return null;
  const topicDir = path.join(contentDir, topicSlug);
  if (!fs.existsSync(topicDir) || !fs.statSync(topicDir).isDirectory()) {
    return null;
  }

  const meta = KNOWN_TOPICS[topicSlug] || {
    slug: topicSlug,
    title: topicSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    subtitle: "Practice Topic",
    description: `SQL exercises for ${topicSlug}`,
    level: 1,
    order: 1,
    icon: "Database",
  };

  const files = fs.readdirSync(topicDir).filter((f) => f.endsWith(".json"));
  const questions: Array<Omit<QuestionSummary, "status">> = [];
  const numberIndex = buildQuestionNumberIndex();

  for (const f of files) {
    try {
      const raw = fs.readFileSync(path.join(topicDir, f), "utf8");
      const json = JSON.parse(raw);
      const order = json.order || 0;
      questions.push({
        slug: json.slug,
        title: json.title,
        topic: json.topic || topicSlug,
        level: json.level || 1,
        difficulty: json.difficulty || "easy",
        dataset: json.dataset,
        order,
        problemNumber: numberIndex.get(json.slug) ?? order,
      });
    } catch {
      // Ignore invalid files
    }
  }

  questions.sort((a, b) => a.order - b.order);

  return {
    topic: {
      ...meta,
      questionCount: questions.length,
    },
    questions,
  };
}

export function getInterviewPatternTitle(slug: string): string | undefined {
  return Object.hasOwn(interviewPatterns, slug)
    ? interviewPatterns[slug as keyof typeof interviewPatterns]
    : undefined;
}

let interviewCatalog: Map<string, QuestionFull> | undefined;

function getInterviewCatalog(): Map<string, QuestionFull> {
  if (interviewCatalog) return interviewCatalog;
  const questions = new Map<string, QuestionFull>();
  if (fs.existsSync(interviewDir)) {
    for (const pattern of Object.keys(interviewPatterns)) {
      const folder = path.join(interviewDir, pattern);
      if (!fs.existsSync(folder)) continue;
      for (const file of fs.readdirSync(folder)) {
        if (!file.endsWith(".json")) continue;
        const question = JSON.parse(fs.readFileSync(path.join(folder, file), "utf8")) as QuestionFull;
        questions.set(question.slug, question);
      }
    }
  }
  interviewCatalog = questions;
  return questions;
}

export function getInterviewQuestions(): Array<Omit<QuestionSummary, "status">> {
  return Array.from(getInterviewCatalog().values(), (question) => ({
    slug: question.slug,
    title: question.title,
    topic: question.topic,
    level: question.level,
    difficulty: question.difficulty,
    dataset: question.dataset,
    order: question.order,
    problemNumber: question.order,
  })).sort((a, b) => a.order - b.order);
}

export function getQuestion(slug: string): QuestionFull | null {
  if (slug.startsWith("iv-")) return getInterviewCatalog().get(slug) ?? null;
  const index = buildQuestionIndex();
  const topic = index.get(slug);
  if (!topic) return null;

  const qPath = path.join(contentDir, topic, `${slug}.json`);
  if (!fs.existsSync(qPath)) return null;

  try {
    const raw = fs.readFileSync(qPath, "utf8");
    return JSON.parse(raw) as QuestionFull;
  } catch {
    return null;
  }
}

export function getSanitizedQuestion(slug: string): QuestionPublic | null {
  const full = getQuestion(slug);
  if (!full) return null;

  return {
    slug: full.slug,
    title: full.title,
    topic: full.topic,
    level: full.level,
    difficulty: full.difficulty,
    dataset: full.dataset,
    order: full.order,
    problemNumber: getQuestionNumber(full.slug) ?? full.order,
    descriptionMarkdown: full.descriptionMarkdown,
    starterQuery: full.starterQuery,
    compare: {
      columns: full.compare.columns,
      rows: full.compare.rows,
    },
    tags: full.tags,
    hintCount: 3,
  };
}

/**
 * Returns the next interview question in order, or the next curriculum problem (within the same topic first,
 * rolling over to the next ordered topic when at the end of a topic), or null at the end.
 */
export function getNextQuestionTarget(currentSlug: string): NextQuestionRef | null {
  const current = getQuestion(currentSlug);
  if (!current) return null;

  if (getInterviewPatternTitle(current.topic)) {
    const questions = getInterviewQuestions();
    const index = questions.findIndex((question) => question.slug === currentSlug);
    const next = questions[index + 1];
    if (!next) return null;
    return {
      slug: next.slug,
      title: next.title,
      problemNumber: next.problemNumber,
      topicSlug: next.topic,
      topicTitle: getInterviewPatternTitle(next.topic) ?? next.topic,
    };
  }

  const topics = getAllTopics();
  const currentTopicIndex = topics.findIndex((t) => t.slug === current.topic);

  const currentTopicData = getTopic(current.topic);
  if (currentTopicData) {
    const idx = currentTopicData.questions.findIndex((q) => q.slug === currentSlug);
    if (idx !== -1 && idx + 1 < currentTopicData.questions.length) {
      const nextQ = currentTopicData.questions[idx + 1];
      return {
        slug: nextQ.slug,
        title: nextQ.title,
        problemNumber: nextQ.problemNumber,
        topicSlug: currentTopicData.topic.slug,
        topicTitle: currentTopicData.topic.title,
      };
    }
  }

  if (currentTopicIndex === -1) return null;

  for (let i = currentTopicIndex + 1; i < topics.length; i++) {
    const nextTopicData = getTopic(topics[i].slug);
    if (nextTopicData && nextTopicData.questions.length > 0) {
      const firstQ = nextTopicData.questions[0];
      return {
        slug: firstQ.slug,
        title: firstQ.title,
        problemNumber: firstQ.problemNumber,
        topicSlug: nextTopicData.topic.slug,
        topicTitle: nextTopicData.topic.title,
      };
    }
  }

  return null;
}
