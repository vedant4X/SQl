import { type NextRequest } from "next/server";
import { z } from "zod";
import type { RowDataPacket, FieldPacket } from "mysql2";
import { apiError, apiSuccess } from "@/server/api/response";
import { getQuestion } from "@/server/curriculum/catalog";
import { getRoPool } from "@/server/db/pools";
import { env } from "@/server/env";
import { validateCsrf } from "@/server/auth/csrf";

export const dynamic = "force-dynamic";

const paramSchema = z.object({
  slug: z.string().min(1).max(64),
});

const bodySchema = z
  .object({
    table: z.string().min(1).max(64),
  })
  .strict();

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", csrf.status || 403, "CSRF_ERROR");
  }

  const params = await context.params;
  const paramParsed = paramSchema.safeParse(params);
  if (!paramParsed.success) {
    return apiError("Invalid question slug", 400, "BAD_REQUEST");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON body", 400, "BAD_REQUEST");
  }

  const bodyParsed = bodySchema.safeParse(body);
  if (!bodyParsed.success) {
    return apiError(
      "Validation failed: table must be a string",
      400,
      "VALIDATION_ERROR",
      { table: "Table name is required" }
    );
  }

  const question = getQuestion(paramParsed.data.slug);
  if (!question) {
    return apiError("Question not found", 404, "NOT_FOUND");
  }

  const pool = getRoPool();
  const targetSchema = `ds_${question.dataset}_sample`;

  try {
    // 1. Verify table exists in the question's sample dataset
    const [tableRows] = await pool.query<RowDataPacket[]>(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
      [targetSchema]
    );

    const allowedTables = tableRows.map((r) => (r.TABLE_NAME as string).toLowerCase());
    const requestedTable = bodyParsed.data.table.toLowerCase();

    const matchedTable = tableRows.find(
      (r) => (r.TABLE_NAME as string).toLowerCase() === requestedTable
    );

    if (!matchedTable || !allowedTables.includes(requestedTable)) {
      return apiError(
        `Table "${bodyParsed.data.table}" does not exist in dataset "${question.dataset}".`,
        400,
        "INVALID_TABLE"
      );
    }

    const actualTableName = matchedTable.TABLE_NAME as string;

    // 2. Fetch first 10 rows in a read-only transaction with statement timeout
    const conn = await pool.getConnection();
    try {
      const timeoutMs = env.STATEMENT_TIMEOUT_MS || 5000;
      await conn.query("SET SESSION max_execution_time = ?", [timeoutMs]);
      await conn.query("START TRANSACTION READ ONLY");
      await conn.query(`USE \`${targetSchema}\``);

      const [rows, fields] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM \`${actualTableName}\` LIMIT 10`
      );

      await conn.query("ROLLBACK");

      const columns = ((fields as FieldPacket[]) || []).map((f) => f.name);

      return apiSuccess({
        dataset: question.dataset,
        table: actualTableName,
        columns,
        rows,
      });
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error("Failed to preview table data:", err);
    return apiError("Failed to preview table data", 500, "INTERNAL_ERROR");
  }
}
