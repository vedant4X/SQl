import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import type { RowDataPacket } from "mysql2";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { getQuestion, getQuestionNumber, getNextQuestionTarget } from "@/server/curriculum/catalog";
import { getAppPool, getRoPool } from "@/server/db/pools";
import { validateSession, getSessionCookieName, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { PracticeClient } from "@/components/practice/PracticeClient";
import { TableMeta } from "@/components/practice/SchemaExplorer";

interface PracticePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PracticePageProps): Promise<Metadata> {
  const { slug } = await params;
  const question = getQuestion(slug);
  if (!question) {
    return {
      title: `Question Not Found - ${BRAND_NAME}`,
    };
  }

  const problemNumber = getQuestionNumber(question.slug) ?? question.order;

  return {
    title: `#${problemNumber} ${question.title} - Practice IDE - ${BRAND_NAME}`,
    description: `Solve "#${problemNumber} ${question.title}" in MySQL 8.4 against deterministic hidden test suites.`,
  };
}

export default async function PracticePage({ params }: PracticePageProps) {
  const { slug } = await params;
  const question = getQuestion(slug);

  if (!question) {
    notFound();
  }

  // 1. Authenticate user if session cookie is present
  const cookieStore = await cookies();
  const sessionToken =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;
  let session = null;
  try {
    session = sessionToken ? await validateSession(sessionToken) : null;
  } catch (err) {
    console.error("Practice page session validation error:", err);
  }

  // 2. Fetch schema columns for ds_${dataset}_sample
  const tableMap = new Map<string, TableMeta>();
  try {
    const roPool = getRoPool();
    const schemaName = `ds_${question.dataset}_sample`;
    const [cols] = await roPool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME as tableName, COLUMN_NAME as columnName, DATA_TYPE as dataType, IS_NULLABLE as isNullable, COLUMN_KEY as columnKey
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [schemaName]
    );

    cols.forEach((c) => {
      if (!tableMap.has(c.tableName)) {
        tableMap.set(c.tableName, { name: c.tableName, columns: [] });
      }
      tableMap.get(c.tableName)!.columns.push({
        name: c.columnName,
        type: c.dataType,
        nullable: c.isNullable === "YES",
        isPrimary: c.columnKey === "PRI",
      });
    });
  } catch (err) {
    console.error("Practice page schema lookup error:", err);
  }
  const tables = Array.from(tableMap.values());

  // 3. If user is logged in, fetch user draft, progress, and bookmark state
  let initialDraft: string | null = null;
  let initialSaved = false;
  let initialProgress: {
    status: "attempted" | "solved";
    attempts: number;
    hintsUsed: number;
    solutionViewed: boolean;
    lastSolvedQuery?: string | null;
    bestRuntimeMs?: number | null;
    referenceQuery?: string;
    solutionExplanation?: string;
  } | null = null;

  if (session) {
    try {
      const appPool = getAppPool();

      // Draft
      const [draftRows] = await appPool.query<RowDataPacket[]>(
        "SELECT draft_text FROM user_drafts WHERE user_id = ? AND question_id = ?",
        [session.userId, question.slug]
      );
      if (draftRows.length > 0) {
        initialDraft = draftRows[0].draft_text;
      }

      // Progress
      const [progRows] = await appPool.query<RowDataPacket[]>(
        "SELECT status, attempts, hints_used, solution_viewed, last_solved_query, best_runtime_ms FROM question_progress WHERE user_id = ? AND question_id = ?",
        [session.userId, question.slug]
      );
      if (progRows.length > 0) {
        const p = progRows[0];
        const viewed = Boolean(p.solution_viewed);
        initialProgress = {
          status: p.status,
          attempts: p.attempts,
          hintsUsed: p.hints_used,
          solutionViewed: viewed,
          lastSolvedQuery: p.last_solved_query,
          bestRuntimeMs: p.best_runtime_ms,
          referenceQuery: viewed ? question.referenceQuery : undefined,
          solutionExplanation: viewed ? question.solutionExplanation : undefined,
        };
      }

      const [savedRows] = await appPool.query<RowDataPacket[]>(
        "SELECT 1 FROM saved_questions WHERE user_id = ? AND question_id = ? LIMIT 1",
        [session.userId, question.slug]
      );
      initialSaved = savedRows.length > 0;
    } catch (err) {
      console.error("Practice page user progress lookup error:", err);
    }
  }

  // 4. Client-safe question metadata
  // Hints: only send hints that the user has already unlocked!
  const hintsAllowedCount = initialProgress?.hintsUsed || 0;
  const safeHints = question.hints.slice(0, hintsAllowedCount);
  const nextQuestion = getNextQuestionTarget(question.slug);
  const problemNumber = getQuestionNumber(question.slug) ?? question.order;

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />
      <main id="main-content" className="flex-1 flex flex-col overflow-hidden">
        <PracticeClient
          question={{
            slug: question.slug,
            title: question.title,
            problemNumber,
            topicSlug: question.topic,
            level: question.level,
            difficulty: question.difficulty,
            dataset: question.dataset,
            descriptionMarkdown: question.descriptionMarkdown,
            starterQuery: question.starterQuery,
            hints: safeHints,
          }}
          nextQuestion={nextQuestion}
          tables={tables}
          initialDraft={initialDraft}
          initialSaved={initialSaved}
          initialProgress={initialProgress}
          user={
            session
              ? {
                  id: session.user.id,
                  displayName: session.user.displayName,
                }
              : null
          }
        />
      </main>
    </div>
  );
}
