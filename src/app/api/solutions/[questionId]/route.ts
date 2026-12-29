import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { getInterviewPatternTitle, getQuestion, getQuestionNumber } from "@/server/curriculum/catalog";

export async function GET(
  req: Request,
  props: { params: Promise<{ questionId: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: "AUTH_REQUIRED", message: "Sign in to view your saved solution." },
      { status: 401 }
    );
  }

  const { questionId } = await props.params;
  const pool = getAppPool();

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT 
       question_id,
       attempts,
       hints_used,
       first_solved_at,
       best_runtime_ms,
       last_solved_query,
       last_solved_at
     FROM question_progress
     WHERE user_id = ? AND question_id = ? AND status = 'solved' AND last_solved_query IS NOT NULL
     LIMIT 1`,
    [session.userId, questionId]
  );

  if (rows.length === 0) {
    return NextResponse.json(
      { error: "No solved solution found for this question" },
      { status: 404 }
    );
  }

  const r = rows[0];
  const q = getQuestion(r.question_id);

  return NextResponse.json({
    questionId: r.question_id,
    title: q?.title || r.question_id,
    problemNumber: q ? (getQuestionNumber(q.slug) ?? q.order) : null,
    topicSlug: q?.topic || "unknown",
    topicTitle: q ? getInterviewPatternTitle(q.topic) : undefined,
    difficulty: q?.difficulty || "easy",
    attempts: r.attempts,
    hintsUsed: r.hints_used,
    firstSolvedAt: r.first_solved_at ? new Date(r.first_solved_at).toISOString() : null,
    bestRuntimeMs: r.best_runtime_ms,
    lastSolvedQuery: r.last_solved_query,
    lastSolvedAt: r.last_solved_at ? new Date(r.last_solved_at).toISOString() : null,
  });
}
