import { NextResponse } from "next/server";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { getQuestion } from "@/server/curriculum/catalog";

export async function POST(
  req: Request,
  props: { params: Promise<{ slug: string }> }
) {
  try {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return NextResponse.json({ error: csrf.error }, { status: csrf.status });
    }

    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { error: "AUTH_REQUIRED", message: "Sign in to bookmark questions." },
        { status: 401 }
      );
    }

    const { slug } = await props.params;
    if (!getQuestion(slug)) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }

    const pool = getAppPool();
    const now = new Date();

    await pool.query(
      "INSERT IGNORE INTO saved_questions (user_id, question_id, created_at) VALUES (?, ?, ?)",
      [session.userId, slug, formatUtcDateTime(now)]
    );

    return NextResponse.json({ saved: true });
  } catch (err) {
    console.error("Save question POST error:", err);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Unable to save question right now." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  props: { params: Promise<{ slug: string }> }
) {
  try {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return NextResponse.json({ error: csrf.error }, { status: csrf.status });
    }

    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { error: "AUTH_REQUIRED", message: "Sign in to bookmark questions." },
        { status: 401 }
      );
    }

    const { slug } = await props.params;
    const pool = getAppPool();

    await pool.query(
      "DELETE FROM saved_questions WHERE user_id = ? AND question_id = ?",
      [session.userId, slug]
    );

    return NextResponse.json({ saved: false });
  } catch (err) {
    console.error("Save question DELETE error:", err);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Unable to remove saved question right now." },
      { status: 500 }
    );
  }
}
