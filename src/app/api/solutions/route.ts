import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { getInterviewPatternTitle, getQuestion, getQuestionNumber } from "@/server/curriculum/catalog";

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: "AUTH_REQUIRED", message: "Sign in to view your saved solutions." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10) || 20)
  );
  const offset = (page - 1) * pageSize;

  const pool = getAppPool();

  const [countRows] = await pool.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS total FROM question_progress WHERE user_id = ? AND status = 'solved' AND last_solved_query IS NOT NULL",
    [session.userId]
  );
  const total = Number(countRows[0]?.total || 0);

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
     WHERE user_id = ? AND status = 'solved' AND last_solved_query IS NOT NULL
     ORDER BY last_solved_at DESC
     LIMIT ? OFFSET ?`,
    [session.userId, pageSize, offset]
  );

  const solutions = rows.map((r) => {
    const q = getQuestion(r.question_id);
    return {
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
    };
  });

  return NextResponse.json({
    solutions,
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  });
}
