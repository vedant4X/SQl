import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { formatUtcDateTime } from "@/server/db";
import { PLAYGROUND_DRAFT_KEY } from "@/lib/drafts";

export async function GET(
  req: Request,
  props: { params: Promise<{ slug: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ draftText: null });
  }

  const { slug } = await props.params;
  if (slug === PLAYGROUND_DRAFT_KEY) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const pool = getAppPool();

  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT draft_text, updated_at FROM user_drafts WHERE user_id = ? AND question_id = ?",
    [session.userId, slug]
  );

  if (rows.length === 0) {
    return NextResponse.json({ draftText: null, updatedAt: null });
  }

  return NextResponse.json({
    draftText: rows[0].draft_text,
    updatedAt: new Date(rows[0].updated_at).toISOString(),
  });
}

export async function PUT(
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
      { error: "AUTH_REQUIRED", message: "Sign in to save drafts to the cloud." },
      { status: 401 }
    );
  }

  const { slug } = await props.params;
  if (slug === PLAYGROUND_DRAFT_KEY) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: { draftText?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const draftText = body.draftText;
  if (typeof draftText !== "string") {
    return NextResponse.json(
      { error: "draftText must be a string" },
      { status: 400 }
    );
  }

  if (draftText.length > 50000) {
    return NextResponse.json(
      { error: "Draft exceeds maximum allowed size (50KB)" },
      { status: 400 }
    );
  }

  const pool = getAppPool();
  const now = new Date();
  const nowFormatted = formatUtcDateTime(now);

  await pool.query(
    `INSERT INTO user_drafts (user_id, question_id, draft_text, updated_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE draft_text = VALUES(draft_text), updated_at = VALUES(updated_at)`,
    [session.userId, slug, draftText, nowFormatted]
  );

  return NextResponse.json({
    success: true,
    savedAt: now.toISOString(),
  });
}
