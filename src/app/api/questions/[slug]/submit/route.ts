import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getQuestion } from "@/server/curriculum/catalog";
import { judgeSubmission } from "@/server/judge/judge";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { calculateQuestionXp } from "@/server/xp";

export async function POST(
  req: Request,
  props: { params: Promise<{ slug: string }> }
) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return NextResponse.json({ error: csrf.error }, { status: csrf.status });
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      {
        error: "AUTH_REQUIRED",
        message: "Sign in or create an account to submit your solution and record your progress.",
      },
      { status: 401 }
    );
  }

  const { slug } = await props.params;
  const question = getQuestion(slug);
  if (!question) {
    return NextResponse.json({ error: "Question not found" }, { status: 404 });
  }

  let body: { query?: string; submissionId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const query = body.query;
  const submissionId = body.submissionId;

  if (typeof query !== "string" || !query.trim()) {
    return NextResponse.json(
      { error: "Query must be a non-empty string" },
      { status: 400 }
    );
  }

  if (
    typeof submissionId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      submissionId
    )
  ) {
    return NextResponse.json(
      { error: "Valid UUID submissionId is required for idempotency" },
      { status: 400 }
    );
  }

  // Rate limiting (30/min per user)
  const rateLimitKey = `submit:user:${session.userId}`;
  const rateCheck = await checkRateLimit(rateLimitKey, 30, 60);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait a moment before submitting again.",
        retryAfter: rateCheck.retryAfter,
      },
      {
        status: 429,
        headers: rateCheck.retryAfter
          ? { "Retry-After": String(rateCheck.retryAfter) }
          : undefined,
      }
    );
  }

  const pool = getAppPool();

  // Idempotency check: see if submissionId already recorded
  const [existingSubmissions] = await pool.query<RowDataPacket[]>(
    "SELECT id, verdict, passed, total, runtime_ms, error_code, created_at FROM submissions WHERE id = ? AND user_id = ?",
    [submissionId, session.userId]
  );

  if (existingSubmissions.length > 0) {
    const existing = existingSubmissions[0];
    return NextResponse.json({
      verdict: existing.verdict,
      passed: existing.passed,
      total: existing.total,
      runtimeMs: existing.runtime_ms,
      xpAwarded: 0,
      solutionSaved: existing.verdict === "correct",
      savedAt: new Date(existing.created_at).toISOString(),
      idempotentReplay: true,
    });
  }

  // Judge submission against MySQL
  const judgeResult = await judgeSubmission(question, query);

  const now = new Date();
  const nowFormatted = formatUtcDateTime(now);
  let xpAwarded = 0;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Fetch existing question progress
    const [progressRows] = await conn.query<RowDataPacket[]>(
      "SELECT status, attempts, hints_used, solution_viewed, first_solved_at, best_runtime_ms FROM question_progress WHERE user_id = ? AND question_id = ? FOR UPDATE",
      [session.userId, question.slug]
    );

    const existingProgress = progressRows.length > 0 ? progressRows[0] : null;
    const isFirstSolve =
      judgeResult.verdict === "correct" &&
      (!existingProgress || !existingProgress.first_solved_at);

    // 2. Insert into submissions
    await conn.query(
      `INSERT INTO submissions 
       (id, user_id, question_id, query_text, verdict, passed, total, runtime_ms, error_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        submissionId,
        session.userId,
        question.slug,
        query,
        judgeResult.verdict,
        judgeResult.passed,
        judgeResult.total,
        judgeResult.runtimeMs,
        judgeResult.error?.code || null,
        nowFormatted,
      ]
    );

    // 3. Award XP on first solve
    if (isFirstSolve) {
      const hintsUsed = existingProgress ? existingProgress.hints_used : 0;
      const solutionViewed = existingProgress
        ? Boolean(existingProgress.solution_viewed)
        : false;
      const calculatedXp = calculateQuestionXp(
        question.difficulty,
        hintsUsed,
        solutionViewed
      );

      if (calculatedXp > 0) {
        xpAwarded = calculatedXp;
        const xpEventId = crypto.randomUUID();
        await conn.query(
          `INSERT IGNORE INTO xp_events (id, user_id, question_id, amount, created_at)
           VALUES (?, ?, ?, ?, ?)`,
          [xpEventId, session.userId, question.slug, xpAwarded, nowFormatted]
        );
      }
    }

    // 4. Upsert question progress
    if (!existingProgress) {
      await conn.query(
        `INSERT INTO question_progress
         (user_id, question_id, status, attempts, hints_used, solution_viewed, first_solved_at, best_runtime_ms, last_solved_query, last_solved_at, last_solved_submission_id)
         VALUES (?, ?, ?, 1, 0, 0, ?, ?, ?, ?, ?)`,
        [
          session.userId,
          question.slug,
          judgeResult.verdict === "correct" ? "solved" : "attempted",
          judgeResult.verdict === "correct" ? nowFormatted : null,
          judgeResult.verdict === "correct" ? judgeResult.runtimeMs : null,
          judgeResult.verdict === "correct" ? query : null,
          judgeResult.verdict === "correct" ? nowFormatted : null,
          judgeResult.verdict === "correct" ? submissionId : null,
        ]
      );
    } else {
      const isCorrect = judgeResult.verdict === "correct";
      await conn.query(
        `UPDATE question_progress SET
           attempts = attempts + 1,
           status = IF(? = 1, 'solved', status),
           first_solved_at = IF(? = 1, COALESCE(first_solved_at, ?), first_solved_at),
           best_runtime_ms = IF(? = 1, LEAST(COALESCE(best_runtime_ms, ?), ?), best_runtime_ms),
           last_solved_query = IF(? = 1, ?, last_solved_query),
           last_solved_at = IF(? = 1, ?, last_solved_at),
           last_solved_submission_id = IF(? = 1, ?, last_solved_submission_id)
         WHERE user_id = ? AND question_id = ?`,
        [
          isCorrect ? 1 : 0,
          isCorrect ? 1 : 0,
          nowFormatted,
          isCorrect ? 1 : 0,
          judgeResult.runtimeMs,
          judgeResult.runtimeMs,
          isCorrect ? 1 : 0,
          query,
          isCorrect ? 1 : 0,
          nowFormatted,
          isCorrect ? 1 : 0,
          submissionId,
          session.userId,
          question.slug,
        ]
      );
    }

    await conn.commit();
  } catch (dbErr) {
    await conn.rollback();
    throw dbErr;
  } finally {
    conn.release();
  }

  return NextResponse.json({
    verdict: judgeResult.verdict,
    passed: judgeResult.passed,
    total: judgeResult.total,
    runtimeMs: judgeResult.runtimeMs,
    xpAwarded,
    solutionSaved: judgeResult.verdict === "correct",
    savedAt: now.toISOString(),
    sampleDiff: judgeResult.sampleDiff,
    error: judgeResult.error,
    message: judgeResult.message,
  });
}
