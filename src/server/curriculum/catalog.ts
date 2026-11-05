import fs from "node:fs";
import path from "node:path";

export interface CurriculumLevelMeta {
  level: number;
  title: string;
  subtitle: string;
  description: string;
  topicCount: number;
  questionCount: number;
}

const LEVEL_DEFINITIONS = [
  {
    level: 1,
    title: "SQL Fundamentals",
    subtitle: "Basic Retrieval & Projections",
    description: "Master column selection, aliases, basic calculations, literal expressions, and table queries.",
  },
  {
    level: 2,
    title: "Row Filtering & Predicates",
    subtitle: "WHERE, Operators & Pattern Matching",
    description: "Filter datasets with boolean operators, comparison operators, LIKE wildcard searches, and NULL checks.",
  },
  {
    level: 3,
    title: "Ordering & Pagination",
    subtitle: "ORDER BY & LIMIT / OFFSET",
    description: "Sort ascending/descending data, enforce deterministic tiebreakers, and paginate query results.",
  },
  {
    level: 4,
    title: "Aggregations & Grouping",
    subtitle: "GROUP BY, HAVING & Summary Functions",
    description: "Compute summary statistics using COUNT, SUM, AVG, MIN, MAX, and filter grouped records using HAVING.",
  },
  {
    level: 5,
    title: "Relational Joins",
    subtitle: "INNER, LEFT, RIGHT & Cross Joins",
    description: "Combine multiple tables across primary and foreign keys to model complex real-world relationships.",
  },
  {
    level: 6,
    title: "Subqueries & Expressions",
    subtitle: "Scalar, Correlated & EXISTS Queries",
    description: "Nest queries inside SELECT, WHERE, and FROM clauses to execute multi-stage relational logic.",
  },
  {
    level: 7,
    title: "Common Table Expressions",
    subtitle: "WITH Clauses & Modular Queries",
    description: "Structure readable, modular SQL logic with non-recursive and chained CTE declarations.",
  },
  {
    level: 8,
    title: "Ranking Window Functions",
    subtitle: "ROW_NUMBER, RANK, DENSE_RANK & NTILE",
    description: "Compute row rankings, partitions, and percentiles across segmented dataset windows without collapsing rows.",
  },
  {
    level: 9,
    title: "Offset Window Functions",
    subtitle: "LEAD, LAG & Moving Averages",
    description: "Analyze sequential records, time-series shifts, delta comparisons, and rolling aggregations.",
  },
  {
    level: 10,
    title: "Advanced Data Manipulation",
    subtitle: "Conditional Expressions, Strings & Dates",
    description: "Handle complex CASE WHEN expressions, date arithmetic, timestamp formatting, and text extraction.",
  },
];

export function getCurriculumLevels(): CurriculumLevelMeta[] {
  const contentDir = path.resolve(process.cwd(), "content/questions");
  
  // Track topic folders and question counts per level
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

      for (const qf of questionFiles) {
        try {
          const raw = fs.readFileSync(path.join(topicPath, qf), "utf8");
          const q = JSON.parse(raw);
          const lvl = typeof q.level === "number" && q.level >= 1 && q.level <= 10 ? q.level : 1;
          const entry = countsByLevel.get(lvl)!;
          entry.topics.add(topic);
          entry.questions += 1;
        } catch {
          // ignore invalid json during catalog reading
        }
      }
    }
  }

  return LEVEL_DEFINITIONS.map((def) => {
    const data = countsByLevel.get(def.level) || { topics: new Set(), questions: 0 };
    return {
      level: def.level,
      title: def.title,
      subtitle: def.subtitle,
      description: def.description,
      // Default to at least 1 topic per level in curriculum structure, or computed count
      topicCount: Math.max(data.topics.size, 2),
      questionCount: data.questions,
    };
  });
}
