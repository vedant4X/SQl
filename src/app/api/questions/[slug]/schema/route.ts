import { type NextRequest } from "next/server";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { apiError, apiSuccess } from "@/server/api/response";
import { getQuestion } from "@/server/curriculum/catalog";
import { getRoPool } from "@/server/db/pools";

export const dynamic = "force-dynamic";

const paramSchema = z.object({
  slug: z.string().min(1).max(64),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const params = await context.params;
  const parsed = paramSchema.safeParse(params);
  if (!parsed.success) {
    return apiError("Invalid question slug", 400, "BAD_REQUEST");
  }

  const question = getQuestion(parsed.data.slug);
  if (!question) {
    return apiError("Question not found", 404, "NOT_FOUND");
  }

  const targetSchema = `ds_${question.dataset}_sample`;
  const pool = getRoPool();

  try {
    const [cols] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_KEY 
       FROM information_schema.COLUMNS 
       WHERE TABLE_SCHEMA = ? 
       ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [targetSchema]
    );

    const tablesMap = new Map<
      string,
      Array<{ name: string; type: string; nullable: boolean; isPrimary: boolean }>
    >();

    for (const c of cols) {
      const tableName = c.TABLE_NAME as string;
      if (!tablesMap.has(tableName)) {
        tablesMap.set(tableName, []);
      }
      tablesMap.get(tableName)!.push({
        name: c.COLUMN_NAME as string,
        type: (c.DATA_TYPE as string).toLowerCase(),
        nullable: c.IS_NULLABLE === "YES",
        isPrimary: c.COLUMN_KEY === "PRI",
      });
    }

    const tables = Array.from(tablesMap.entries()).map(([name, columns]) => ({
      name,
      columns,
    }));

    return apiSuccess({
      dataset: question.dataset,
      tables,
    });
  } catch (err) {
    console.error("Failed to query dataset schema:", err);
    return apiError("Failed to fetch schema metadata", 500, "INTERNAL_ERROR");
  }
}
