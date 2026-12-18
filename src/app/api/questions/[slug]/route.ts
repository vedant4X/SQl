import { type NextRequest } from "next/server";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { apiError, apiSuccess } from "@/server/api/response";
import { getSanitizedQuestion, getNextQuestionTarget } from "@/server/curriculum/catalog";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";

export const dynamic = "force-dynamic";

const paramSchema = z.object({
  slug: z.string().min(1).max(64),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const params = await context.params;
  const parsed = paramSchema.safeParse(params);
  if (!parsed.success) {
    return apiError("Invalid question slug", 400, "BAD_REQUEST");
  }

  const question = getSanitizedQuestion(parsed.data.slug);
  if (!question) {
    return apiError("Question not found", 404, "NOT_FOUND");
  }

  // Check if session exists to attach user's progress
  const session = await getSessionFromRequest(req);
  let userProgress = null;

  if (session) {
    try {
      const pool = getAppPool();
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT status, attempts, hints_used, solution_viewed, best_runtime_ms
         FROM question_progress
         WHERE user_id = ? AND question_id = ?
         LIMIT 1`,
        [session.userId, question.slug]
      );

      if (rows.length > 0) {
        const r = rows[0];
        userProgress = {
          status: r.status,
          attempts: r.attempts,
          hintsUsed: r.hints_used,
          solutionViewed: Boolean(r.solution_viewed),
          bestRuntimeMs: r.best_runtime_ms,
        };
      }
    } catch (err) {
      console.error("Failed to query question progress:", err);
    }
  }

  return apiSuccess({
    ...question,
    nextQuestion: getNextQuestionTarget(question.slug),
    userProgress,
  });
}
