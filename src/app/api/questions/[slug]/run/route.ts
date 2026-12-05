import { NextResponse } from "next/server";
import { getQuestion } from "@/server/curriculum/catalog";
import { runJudgeQuery } from "@/server/judge/runner";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getGuestIdFromRequest } from "@/server/auth/guest";
import { getClientIp } from "@/server/auth/ip";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { env } from "@/server/env";

export async function POST(
  req: Request,
  props: { params: Promise<{ slug: string }> }
) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return NextResponse.json({ error: csrf.error }, { status: csrf.status });
  }

  const { slug } = await props.params;
  const question = getQuestion(slug);
  if (!question) {
    return NextResponse.json({ error: "Question not found" }, { status: 404 });
  }

  let body: { query?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const query = body.query;
  if (typeof query !== "string" || !query.trim()) {
    return NextResponse.json(
      { error: "Query must be a non-empty string" },
      { status: 400 }
    );
  }

  if (query.length > env.MAX_QUERY_LENGTH) {
    return NextResponse.json(
      { error: `Query exceeds maximum allowed length of ${env.MAX_QUERY_LENGTH} characters` },
      { status: 400 }
    );
  }

  // Rate limiting (30/min per user or IP/guest)
  const session = await getSessionFromRequest(req);
  const guestId = getGuestIdFromRequest(req);
  const ip = getClientIp(req);

  const rateLimitKey = session
    ? `run:user:${session.userId}`
    : `run:guest:${guestId || ip}`;

  const rateCheck = await checkRateLimit(rateLimitKey, 30, 60);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait a moment before running again.",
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

  try {
    const result = await runJudgeQuery(question.dataset, "sample", query);
    return NextResponse.json({
      success: true,
      columns: result.columns,
      rows: result.rows,
      rowCount: result.rowCount,
      truncated: result.truncated,
      executionTimeMs: result.executionTimeMs,
    });
  } catch (err: unknown) {
    const errorObj = err as { code?: string; message?: string };
    return NextResponse.json({
      success: false,
      error: {
        code: errorObj.code || "QUERY_ERROR",
        message: errorObj.message || "Failed to execute query.",
      },
    });
  }
}
