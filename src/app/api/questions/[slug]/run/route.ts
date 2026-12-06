import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getQuestion } from "@/server/curriculum/catalog";
import { runJudgeQuery } from "@/server/judge/runner";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { getGuestIdFromRequest } from "@/server/auth/guest";
import { getClientIp } from "@/server/auth/ip";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { env } from "@/server/env";

const KNOWN_SQL_ERROR_CODES = new Set([
  "SYNTAX_ERROR",
  "INVALID_SQL",
  "FORBIDDEN_QUERY",
  "FORBIDDEN_STATEMENT",
  "FORBIDDEN_FUNCTION",
  "FORBIDDEN_SCHEMA",
  "TOO_MANY_STATEMENTS",
  "MULTI_STATEMENT",
  "QUERY_TOO_LONG",
  "TIMEOUT",
  "RESULT_TOO_LARGE",
  "UNKNOWN_TABLE",
  "UNKNOWN_COLUMN",
  "AMBIGUOUS_COLUMN",
  "GROUP_BY_VIOLATION",
  "SUBQUERY_CARDINALITY",
  "PERMISSION_DENIED",
  "SQL_ERROR",
  "QUERY_ERROR",
]);

export async function POST(
  req: Request,
  props: { params: Promise<{ slug: string }> }
) {
  try {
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

    const session = await getSessionFromRequest(req);
    const guestId = getGuestIdFromRequest(req);
    const ip = getClientIp(req);

    if (session) {
      const rateCheck = await checkRateLimit(`run:user:${session.userId}`, 30, 60);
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
    } else {
      if (guestId) {
        const guestCheck = await checkRateLimit(`run:guest:${guestId}`, 30, 60);
        if (!guestCheck.allowed) {
          return NextResponse.json(
            {
              error: "Rate limit exceeded. Please wait a moment before running again.",
              retryAfter: guestCheck.retryAfter,
            },
            {
              status: 429,
              headers: guestCheck.retryAfter
                ? { "Retry-After": String(guestCheck.retryAfter) }
                : undefined,
            }
          );
        }
      }
      const ipCheck = await checkRateLimit(`run:ip:${ip}`, 30, 60);
      if (!ipCheck.allowed) {
        return NextResponse.json(
          {
            error: "Rate limit exceeded. Please wait a moment before running again.",
            retryAfter: ipCheck.retryAfter,
          },
          {
            status: 429,
            headers: ipCheck.retryAfter
              ? { "Retry-After": String(ipCheck.retryAfter) }
              : undefined,
          }
        );
      }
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
      if (errorObj.code && KNOWN_SQL_ERROR_CODES.has(errorObj.code)) {
        return NextResponse.json({
          success: false,
          error: {
            code: errorObj.code,
            message: errorObj.message || "Failed to execute query.",
          },
        });
      }
      throw err;
    }
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:PRACTICE:RUN:${requestId}]`, err);
    return NextResponse.json(
      { error: "Practice service is temporarily unavailable.", requestId },
      { status: 500 }
    );
  }
}
