import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { z } from "zod";
import { getQuestion } from "@/server/curriculum/catalog";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";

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
      { error: "AUTH_REQUIRED", message: "Sign in to view the solution." },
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

  const parsed = z.object({ confirm: z.literal(true) }).strict().safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Confirmation is required to view reference solution" },
      { status: 400 }
    );
  }

  const pool = getAppPool();

  // Set solution_viewed = 1 in question_progress
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT solution_viewed FROM question_progress WHERE user_id = ? AND question_id = ?",
    [session.userId, question.slug]
  );

  if (rows.length === 0) {
    await pool.query(
      `INSERT INTO question_progress (user_id, question_id, status, attempts, hints_used, solution_viewed)
       VALUES (?, ?, 'attempted', 0, 0, 1)`,
      [session.userId, question.slug]
    );
  } else {
    await pool.query(
      `UPDATE question_progress SET solution_viewed = 1 WHERE user_id = ? AND question_id = ?`,
      [session.userId, question.slug]
    );
  }

  return NextResponse.json({
    referenceQuery: question.referenceQuery,
    solutionExplanation: question.solutionExplanation,
    solutionViewed: true,
  });
}
