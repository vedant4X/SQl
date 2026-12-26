import { type NextRequest } from "next/server";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { apiError, apiSuccess } from "@/server/api/response";
import { getTopic } from "@/server/curriculum/catalog";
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
    return apiError("Invalid topic slug", 400, "BAD_REQUEST");
  }

  const topicData = getTopic(parsed.data.slug);
  if (!topicData) {
    return apiError("Topic not found", 404, "NOT_FOUND");
  }

  // Check if session exists
  const session = await getSessionFromRequest(req);
  const progressMap = new Map<string, "attempted" | "solved">();

  if (session) {
    try {
      const pool = getAppPool();
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT question_id, status FROM question_progress WHERE user_id = ?",
        [session.userId]
      );
      for (const r of rows) {
        progressMap.set(r.question_id, r.status);
      }
    } catch (err) {
      console.error("Failed to query question progress:", err);
    }
  }

  const questionsWithStatus = topicData.questions.map((q) => ({
    ...q,
    status: progressMap.get(q.slug) || null,
  }));

  const orderedQuestions = [
    ...questionsWithStatus.filter((q) => q.status !== "solved"),
    ...questionsWithStatus.filter((q) => q.status === "solved"),
  ];

  return apiSuccess({
    topic: topicData.topic,
    questions: orderedQuestions,
  });
}
