import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { z } from "zod";
import { getQuestion } from "@/server/curriculum/catalog";
import { judgeSubmission } from "@/server/judge/judge";
import { acquireExecutionSlot } from "@/server/judge/semaphore";
import { signGradingOutcome } from "@/server/judge/signature";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { logSecurityEvent } from "@/server/auth/security-log";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { calculateQuestionXp } from "@/server/xp";
import { env } from "@/server/env";

const submitBodySchema = z
  .object({
    query: z.string(),
    submissionId: z.string().uuid(),
  })
  .strict();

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

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawObj = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    ? (rawBody as Record<string, unknown>)
    : null;
  if (!rawObj || typeof rawObj.query !== "string" || !rawObj.query.trim()) {
    return NextResponse.json(
      { error: "Query must be a non-empty string" },
      { status: 400 }
    );
  }

  if (rawObj.query.length > env.MAX_QUERY_LENGTH) {
    return NextResponse.json(
      { error: `Query exceeds maximum allowed length of ${env.MAX_QUERY_LENGTH} characters` },
      { status: 400 }
    );
  }

  const parsedSubmit = submitBodySchema.safeParse(rawBody);
  if (!parsedSubmit.success) {
    return NextResponse.json(
      { error: "Valid UUID submissionId is required for idempotency" },
      { status: 400 }
    );
  }

  const { query, submissionId } = parsedSubmit.data;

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

  const lease = acquireExecutionSlot(`user:${session.userId}`);
  if (!lease) {
    logSecurityEvent("CONCURRENCY_LIMIT", { route: "practice:submit", userId: session.userId });
    return NextResponse.json(
      { error: "Another submission is already being graded. Please wait a moment." },
      { status: 429, headers: { "Retry-After": "2" } }
    );
  }

  // Judge submission against MySQL
  let judgeResult;
  try {
    judgeResult = await judgeSubmission(question, query);
  } finally {
    lease.release();
  }

  const now = new Date();
  const nowFormatted = formatUtcDateTime(now);
  let xpAwarded = 0;

  for (let txAttempt = 0; txAttempt < 4; txAttempt++) {
    const conn = await pool.getConnection();
    xpAwarded = 0;
    try {
      await conn.beginTransaction();

      // 1. Insert submission (handle concurrent duplicate submissionId idempotently)
      const [subInsert] = await conn.query<ResultSetHeader>(
        `INSERT IGNORE INTO submissions 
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

      if (subInsert.affectedRows === 0) {
        await conn.rollback();
        const [dupRows] = await pool.query<RowDataPacket[]>(
          "SELECT id, verdict, passed, total, runtime_ms, created_at FROM submissions WHERE id = ? AND user_id = ? LIMIT 1",
          [submissionId, session.userId]
        );
        if (dupRows.length > 0) {
          const existing = dupRows[0];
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
        return NextResponse.json(
          { error: "Submission ID conflict" },
          { status: 409 }
        );
      }

      // 2. Ensure question_progress row exists, then lock it cleanly
      await conn.query(
        `INSERT IGNORE INTO question_progress
         (user_id, question_id, status, attempts, hints_used, solution_viewed)
         VALUES (?, ?, 'attempted', 0, 0, 0)`,
        [session.userId, question.slug]
      );

      const [progressRows] = await conn.query<RowDataPacket[]>(
        "SELECT status, attempts, hints_used, solution_viewed, first_solved_at, best_runtime_ms FROM question_progress WHERE user_id = ? AND question_id = ? FOR UPDATE",
        [session.userId, question.slug]
      );

      const existingProgress = progressRows[0];
      const isCorrect = judgeResult.verdict === "correct";
      const isFirstSolve = isCorrect && !existingProgress.first_solved_at;

      // 3. Award XP on first solve (enforced by uq_xp_user_question + affectedRows check)
      if (isFirstSolve) {
        const hintsUsed = existingProgress.hints_used;
        const solutionViewed = Boolean(existingProgress.solution_viewed);
        const calculatedXp = calculateQuestionXp(
          question.difficulty,
          hintsUsed,
          solutionViewed
        );

        if (calculatedXp > 0) {
          const xpEventId = crypto.randomUUID();
          const [xpInsert] = await conn.query<ResultSetHeader>(
            `INSERT IGNORE INTO xp_events (id, user_id, question_id, amount, created_at)
             VALUES (?, ?, ?, ?, ?)`,
            [xpEventId, session.userId, question.slug, calculatedXp, nowFormatted]
          );
          if (xpInsert.affectedRows > 0) {
            xpAwarded = calculatedXp;
          }
        }
      }

      // 4. Update question_progress (keep last_solved_query on subsequent incorrect submits)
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

      // 5. Sync user_drafts with the solved query so reload restores the last correct query
      if (isCorrect) {
        await conn.query(
          `INSERT INTO user_drafts (user_id, question_id, draft_text, updated_at)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE draft_text = VALUES(draft_text), updated_at = VALUES(updated_at)`,
          [session.userId, question.slug, query, nowFormatted]
        );
      }

      await conn.commit();
      break;
    } catch (dbErr: unknown) {
      await conn.rollback().catch(() => {});
      const errno = (dbErr as { errno?: number })?.errno;
      if (errno === 1213 && txAttempt < 3) {
        await new Promise((r) => setTimeout(r, 25 + Math.random() * 50));
        continue;
      }
      throw dbErr;
    } finally {
      conn.release();
    }
  }

  const signature = signGradingOutcome({
    userId: session.userId,
    questionSlug: question.slug,
    submissionId,
    verdict: judgeResult.verdict,
    passed: judgeResult.passed,
    total: judgeResult.total,
    runtimeMs: judgeResult.runtimeMs,
    xpAwarded,
  });

  return NextResponse.json({
    verdict: judgeResult.verdict,
    passed: judgeResult.passed,
    total: judgeResult.total,
    runtimeMs: judgeResult.runtimeMs,
    xpAwarded,
    solutionSaved: judgeResult.verdict === "correct",
    savedAt: now.toISOString(),
    sampleDiff: judgeResult.sampleDiff,
    planFeedback: judgeResult.planFeedback,
    error: judgeResult.error,
    message: judgeResult.message,
    attestation: signature,
  });
}
