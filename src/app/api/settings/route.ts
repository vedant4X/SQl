import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { getAppPool, formatUtcDateTime } from "@/server/db";
import { validateCsrf } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/session";
import { formatZodErrors } from "@/server/auth/validation";
import { apiError, apiSuccess } from "@/server/api/response";
import { env } from "@/server/env";
import {
  settingsUpdateSchema,
  type ThemePreference,
  type UserSettingsPayload,
} from "@/server/settings/validation";

async function loadUserSettings(userId: string): Promise<UserSettingsPayload | null> {
  const pool = getAppPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       u.display_name,
       u.timezone,
       us.theme,
       us.practice_mode
     FROM users u
     LEFT JOIN user_settings us ON us.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  const rawTheme = row.theme;
  const theme: ThemePreference =
    rawTheme === "light" || rawTheme === "system" ? rawTheme : "dark";

  return {
    display_name: row.display_name,
    timezone: row.timezone || "UTC",
    theme,
    practice_mode: Boolean(row.practice_mode),
  };
}

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return apiError("Authentication required", 401, "UNAUTHORIZED");
  }

  try {
    const settings = await loadUserSettings(session.userId);
    if (!settings) {
      return apiError("User not found", 404, "NOT_FOUND");
    }
    return apiSuccess({ settings }, 200);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(`[API:SETTINGS:GET:${requestId}]`, err);
    return apiError("An unexpected error occurred", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  }
}

export async function PATCH(req: Request) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return apiError("Authentication required", 401, "UNAUTHORIZED");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError("Invalid settings payload", 400, "VALIDATION_ERROR");
  }

  const parsed = settingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const fields = formatZodErrors(parsed.error);
    return apiError(
      Object.values(fields)[0] || "Invalid settings values",
      400,
      "VALIDATION_ERROR",
      fields
    );
  }

  const updates = parsed.data;
  const pool = getAppPool();
  const conn = await pool.getConnection();
  const nowStr = formatUtcDateTime(new Date());

  try {
    await conn.beginTransaction();

    const [currentRows] = await conn.query<RowDataPacket[]>(
      `SELECT
         u.display_name,
         u.timezone,
         us.theme,
         us.practice_mode
       FROM users u
       LEFT JOIN user_settings us ON us.user_id = u.id
       WHERE u.id = ?
       FOR UPDATE`,
      [session.userId]
    );

    if (currentRows.length === 0) {
      await conn.rollback();
      return apiError("User not found", 404, "NOT_FOUND");
    }

    const cur = currentRows[0];
    const nextDisplayName = updates.display_name ?? cur.display_name;
    const nextTimezone = updates.timezone ?? cur.timezone ?? "UTC";
    const nextTheme: ThemePreference =
      updates.theme ??
      (cur.theme === "light" || cur.theme === "system" ? cur.theme : "dark");
    const nextPracticeMode =
      updates.practice_mode !== undefined ? updates.practice_mode : Boolean(cur.practice_mode);

    if (updates.display_name !== undefined || updates.timezone !== undefined) {
      await conn.query(
        `UPDATE users
         SET display_name = ?, timezone = ?, updated_at = ?
         WHERE id = ?`,
        [nextDisplayName, nextTimezone, nowStr, session.userId]
      );
    }

    await conn.query(
      `INSERT INTO user_settings (user_id, practice_mode, theme, updated_at)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         practice_mode = VALUES(practice_mode),
         theme = VALUES(theme),
         updated_at = VALUES(updated_at)`,
      [session.userId, nextPracticeMode ? 1 : 0, nextTheme, nowStr]
    );

    await conn.commit();

    const settings: UserSettingsPayload = {
      display_name: nextDisplayName,
      timezone: nextTimezone,
      theme: nextTheme,
      practice_mode: nextPracticeMode,
    };

    const res = apiSuccess({ settings }, 200);
    if (updates.theme === "dark" || updates.theme === "light") {
      res.cookies.set("quro_theme", updates.theme, {
        path: "/",
        maxAge: 31536000,
        sameSite: "lax",
        secure: env.NODE_ENV === "production",
        httpOnly: false,
      });
    } else if (updates.theme === "system") {
      res.cookies.set("quro_theme", "", {
        path: "/",
        maxAge: 0,
        expires: new Date(0),
        sameSite: "lax",
        secure: env.NODE_ENV === "production",
        httpOnly: false,
      });
    }

    return res;
  } catch (err) {
    await conn.rollback();
    const requestId = crypto.randomUUID();
    console.error(`[API:SETTINGS:PATCH:${requestId}]`, err);
    return apiError("An unexpected error occurred", 500, "INTERNAL_ERROR", undefined, undefined, requestId);
  } finally {
    conn.release();
  }
}
