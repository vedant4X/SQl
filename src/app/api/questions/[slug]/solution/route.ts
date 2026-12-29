import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { z } from "zod";
import { getQuestion } from "@/server/curriculum/catalog";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";

type SolutionContext = { params: Promise<{ slug: string }> };

async function solutionResponse(req: Request, props: SolutionContext, unlock: boolean) {
  if (unlock) {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return NextResponse.json({ error: csrf.error }, { status: csrf.status });
    }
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

  if (unlock) {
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
  }

  const pool = getAppPool();

  // Set solution_viewed = 1 in question_progress
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT solution_viewed FROM question_progress WHERE user_id = ? AND question_id = ?",
    [session.userId, question.slug]
  );

  if (!unlock && !rows[0]?.solution_viewed) {
    return NextResponse.json({ error: "Reference solution is locked" }, { status: 403 });
  }

  if (unlock && rows.length === 0) {
    await pool.query(
      `INSERT INTO question_progress (user_id, question_id, status, attempts, hints_used, solution_viewed)
       VALUES (?, ?, 'attempted', 0, 0, 1)`,
      [session.userId, question.slug]
    );
  } else if (unlock && !rows[0].solution_viewed) {
    await pool.query(
      `UPDATE question_progress SET solution_viewed = 1 WHERE user_id = ? AND question_id = ?`,
      [session.userId, question.slug]
    );
  }

  return NextResponse.json(
    {
      referenceQuery: question.referenceQuery,
      solutionExplanation: question.solutionExplanation,
      solutionViewed: true,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export function GET(req: Request, props: SolutionContext) {
  return solutionResponse(req, props, false);
}

export function POST(req: Request, props: SolutionContext) {
  return solutionResponse(req, props, true);
}
