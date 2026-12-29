import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { z } from "zod";
import { getQuestion } from "@/server/curriculum/catalog";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";

type HintContext = { params: Promise<{ slug: string; n: string }> };

async function hintResponse(req: Request, props: HintContext, unlock: boolean) {
  if (unlock) {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return NextResponse.json({ error: csrf.error }, { status: csrf.status });
    }
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: "AUTH_REQUIRED", message: "Sign in to unlock hints." },
      { status: 401 }
    );
  }

  const { slug, n } = await props.params;
  const parsedParams = z
    .object({
      slug: z.string().min(1).max(64),
      n: z.enum(["1", "2", "3"]),
    })
    .safeParse({ slug, n });
  if (!parsedParams.success) {
    return NextResponse.json(
      { error: "Hint index must be 1, 2, or 3" },
      { status: 400 }
    );
  }
  const hintIndex = Number(parsedParams.data.n);

  const question = getQuestion(slug);
  if (!question) {
    return NextResponse.json({ error: "Question not found" }, { status: 404 });
  }

  const pool = getAppPool();

  // Upsert hints_used in question_progress
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT hints_used FROM question_progress WHERE user_id = ? AND question_id = ?",
    [session.userId, question.slug]
  );

  if (!unlock) {
    const hintsUsed = Number(rows[0]?.hints_used ?? 0);
    if (hintIndex > hintsUsed) {
      return NextResponse.json({ error: "Hint is locked" }, { status: 403 });
    }
    return NextResponse.json(
      { hint: question.hints[hintIndex - 1], hintsUsed },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  let updatedHintsUsed = hintIndex;
  if (rows.length === 0) {
    await pool.query(
      `INSERT INTO question_progress (user_id, question_id, status, attempts, hints_used, solution_viewed)
       VALUES (?, ?, 'attempted', 0, ?, 0)`,
      [session.userId, question.slug, hintIndex]
    );
  } else {
    updatedHintsUsed = Math.max(rows[0].hints_used, hintIndex);
    await pool.query(
      `UPDATE question_progress SET hints_used = ? WHERE user_id = ? AND question_id = ?`,
      [updatedHintsUsed, session.userId, question.slug]
    );
  }

  const hintText = question.hints[hintIndex - 1];

  return NextResponse.json({
    hint: hintText,
    hintsUsed: updatedHintsUsed,
    xpPenaltyPercent: updatedHintsUsed * 20,
  });
}

export function GET(req: Request, props: HintContext) {
  return hintResponse(req, props, false);
}

export function POST(req: Request, props: HintContext) {
  return hintResponse(req, props, true);
}
