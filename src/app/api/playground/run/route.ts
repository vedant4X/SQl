import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/server/api/response";
import { validateCsrf } from "@/server/auth/csrf";
import { getClientIp } from "@/server/auth/ip";
import { checkRateLimit } from "@/server/auth/rate-limit";
import {
  findActiveSandboxRow,
  getOrCreateSandbox,
} from "@/server/playground/provisioner";
import {
  attachMintedGuestCookie,
  resolvePlaygroundIdentity,
  serializeSandboxState,
} from "@/server/playground/identity";
import { executePlaygroundSql } from "@/server/playground/runner";

const KNOWN_PLAYGROUND_ERRORS = new Set([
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
  "TABLE_LIMIT_EXCEEDED",
  "STORAGE_LIMIT_EXCEEDED",
  "UNKNOWN_TABLE",
  "UNKNOWN_COLUMN",
  "AMBIGUOUS_COLUMN",
  "PERMISSION_DENIED",
  "SQL_ERROR",
  "QUERY_ERROR",
]);

export async function POST(req: Request) {
  let mintedGuestId: string | null = null;
  try {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
    }

    let body: { sql?: unknown };
    try {
      body = await req.json();
    } catch {
      return apiError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    if (typeof body?.sql !== "string" || !body.sql.trim()) {
      return apiError("SQL query must be a non-empty string.", 400, "EMPTY_QUERY");
    }

    const identity = await resolvePlaygroundIdentity(req, true);
    if (!identity) {
      return apiError("Could not resolve sandbox identity.", 400, "IDENTITY_ERROR");
    }
    mintedGuestId = identity.mintedGuestId;

    const ip = getClientIp(req);
    // 1. Per-owner and per-IP execution rate limits
    if (identity.ownerType === "guest") {
      const ownerRate = await checkRateLimit(`playground:run:guest:${identity.ownerId}`, 15, 60);
      if (!ownerRate.allowed) {
        return apiError(
          "Rate limit exceeded. Please wait before running more playground queries.",
          429,
          "RATE_LIMITED",
          undefined,
          ownerRate.retryAfter ? { "Retry-After": String(ownerRate.retryAfter) } : undefined
        );
      }
      const ipRate = await checkRateLimit(`playground:run:ip:${ip}`, 60, 3600);
      if (!ipRate.allowed) {
        return apiError(
          "Hourly execution limit reached for your IP address.",
          429,
          "RATE_LIMITED",
          undefined,
          ipRate.retryAfter ? { "Retry-After": String(ipRate.retryAfter) } : undefined
        );
      }
    } else {
      const userRate = await checkRateLimit(`playground:run:user:${identity.ownerId}`, 30, 60);
      if (!userRate.allowed) {
        return apiError(
          "Rate limit exceeded. Please wait before running more queries.",
          429,
          "RATE_LIMITED",
          undefined,
          userRate.retryAfter ? { "Retry-After": String(userRate.retryAfter) } : undefined
        );
      }
    }

    // 2. Lazy provision with separate provision rate limit for brand-new sandboxes
    const existing = await findActiveSandboxRow(identity.ownerType, identity.ownerId);
    if (!existing || !existing.db_user) {
      const provKey =
        identity.ownerType === "guest"
          ? `playground:provision:ip:${ip}`
          : `playground:provision:user:${identity.ownerId}`;
      const provMax = identity.ownerType === "guest" ? 3 : 5;
      const provRate = await checkRateLimit(provKey, provMax, 3600);
      if (!provRate.allowed) {
        return apiError(
          "Too many new sandboxes created from this address. Please try again later.",
          429,
          "RATE_LIMITED",
          undefined,
          provRate.retryAfter ? { "Retry-After": String(provRate.retryAfter) } : undefined
        );
      }
    }

    const sandbox = await getOrCreateSandbox(identity.ownerType, identity.ownerId);
    const result = await executePlaygroundSql(sandbox, body.sql);

    const res = apiSuccess(
      {
        statementResults: result.statementResults,
        columns: result.columns,
        rows: result.rows,
        rowCount: result.rowCount,
        truncated: result.truncated,
        executionTimeMs: result.executionTimeMs,
        sandbox: serializeSandboxState(sandbox, result.usage),
      },
      200
    );
    return attachMintedGuestCookie(res, identity.mintedGuestId);
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      "message" in err &&
      typeof (err as { code?: unknown }).code === "string" &&
      KNOWN_PLAYGROUND_ERRORS.has((err as { code: string }).code)
    ) {
      const friendly = err as { code: string; message: string };
      const status =
        friendly.code === "PERMISSION_DENIED"
          ? 403
          : friendly.code === "TIMEOUT"
          ? 408
          : 400;
      const errRes = apiError(friendly.message, status, friendly.code);
      return attachMintedGuestCookie(errRes, mintedGuestId);
    }

    const requestId = crypto.randomUUID();
    console.error(`[API:PLAYGROUND:RUN:${requestId}]`, err);
    return apiError(
      "An unexpected error occurred executing your query.",
      500,
      "INTERNAL_ERROR",
      undefined,
      undefined,
      requestId
    );
  }
}
