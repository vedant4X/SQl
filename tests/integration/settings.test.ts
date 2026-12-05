import { describe, it, expect, afterAll } from "vitest";
import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { GET as settingsGetHandler, PATCH as settingsPatchHandler } from "@/app/api/settings/route";
import { GET as authMeHandler } from "@/app/api/auth/me/route";
import { createSession, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getAppPool, formatUtcDateTime } from "@/server/db";
import { env } from "@/server/env";

const createdUserIds: string[] = [];

async function createSeededUser(withSettingsRow = true) {
  const userId = crypto.randomUUID();
  createdUserIds.push(userId);
  const pool = getAppPool();
  const nowStr = formatUtcDateTime(new Date());
  const email = `settings_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  const username = `set_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.slice(0, 24);

  await pool.query(
    `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'hash123', 'Initial User', 'user', 'UTC', ?, ?)`,
    [userId, email, email.toLowerCase(), username, username.toLowerCase(), nowStr, nowStr]
  );

  if (withSettingsRow) {
    await pool.query(
      `INSERT INTO user_settings (user_id, practice_mode, theme, updated_at)
       VALUES (?, 0, 'dark', ?)`,
      [userId, nowStr]
    );
  }

  const session = await createSession(userId, "vitest-settings");
  return { userId, token: session.token };
}

describe("Settings API Integration Tests (/api/settings)", () => {
  afterAll(async () => {
    if (createdUserIds.length > 0) {
      const pool = getAppPool();
      await pool.query("DELETE FROM users WHERE id IN (?)", [createdUserIds]);
    }
  });

  it("rejects unauthenticated GET and PATCH with 401", async () => {
    const getReq = new Request(`${env.APP_BASE_URL}/api/settings`, {
      method: "GET",
    });
    const getRes = await settingsGetHandler(getReq);
    expect(getRes.status).toBe(401);

    const patchReq = new Request(`${env.APP_BASE_URL}/api/settings`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        origin: env.APP_BASE_URL,
      },
      body: JSON.stringify({ display_name: "Hacker" }),
    });
    const patchRes = await settingsPatchHandler(patchReq);
    expect(patchRes.status).toBe(401);
  });

  it("returns current user settings on GET and persists partial & full updates on PATCH", async () => {
    const { userId, token } = await createSeededUser(true);
    const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;

    // 1. Initial GET
    const getRes = await settingsGetHandler(
      new Request(`${env.APP_BASE_URL}/api/settings`, {
        method: "GET",
        headers: { cookie },
      })
    );
    expect(getRes.status).toBe(200);
    const initialJson = await getRes.json();
    expect(initialJson.ok).toBe(true);
    expect(initialJson.data.settings).toEqual({
      display_name: "Initial User",
      timezone: "UTC",
      theme: "dark",
      practice_mode: false,
    });

    // 2. Full valid PATCH
    const patchRes = await settingsPatchHandler(
      new Request(`${env.APP_BASE_URL}/api/settings`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie,
        },
        body: JSON.stringify({
          display_name: "  Grace   Hopper ",
          timezone: "America/New_York",
          theme: "light",
          practice_mode: true,
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.data.settings).toEqual({
      display_name: "Grace Hopper",
      timezone: "America/New_York",
      theme: "light",
      practice_mode: true,
    });

    // Theme cookie synced
    const setCookieHeader = patchRes.headers.get("set-cookie") || "";
    expect(setCookieHeader).toContain("quro_theme=light");

    // 3. Partial PATCH (change theme to system and practice_mode to false only)
    const partialRes = await settingsPatchHandler(
      new Request(`${env.APP_BASE_URL}/api/settings`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie,
        },
        body: JSON.stringify({
          theme: "system",
          practice_mode: false,
        }),
      })
    );
    expect(partialRes.status).toBe(200);
    const partialJson = await partialRes.json();
    expect(partialJson.data.settings).toEqual({
      display_name: "Grace Hopper",
      timezone: "America/New_York",
      theme: "system",
      practice_mode: false,
    });
    expect(partialRes.headers.get("set-cookie") || "").toContain("quro_theme=;");

    // 4. Verify persistence in DB and /api/auth/me
    const pool = getAppPool();
    const [uRows] = await pool.query<RowDataPacket[]>(
      "SELECT display_name, timezone FROM users WHERE id = ?",
      [userId]
    );
    expect(uRows[0]).toEqual({
      display_name: "Grace Hopper",
      timezone: "America/New_York",
    });

    const [sRows] = await pool.query<RowDataPacket[]>(
      "SELECT theme, practice_mode FROM user_settings WHERE user_id = ?",
      [userId]
    );
    expect(sRows[0].theme).toBe("system");
    expect(Boolean(sRows[0].practice_mode)).toBe(false);

    const meRes = await authMeHandler(
      new Request(`${env.APP_BASE_URL}/api/auth/me`, {
        method: "GET",
        headers: { cookie },
      })
    );
    const meJson = await meRes.json();
    expect(meJson.data.user.displayName).toBe("Grace Hopper");
    expect(meJson.data.user.timezone).toBe("America/New_York");
  });

  it("upserts missing user_settings row and rejects invalid settings cleanly without partial DB writes", async () => {
    const { userId, token } = await createSeededUser(false);
    const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;

    // Invalid payload rejected cleanly with field details
    const badRes = await settingsPatchHandler(
      new Request(`${env.APP_BASE_URL}/api/settings`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie,
        },
        body: JSON.stringify({
          display_name: "X",
          timezone: "Mars/Olympus",
          theme: "invalid",
          practice_mode: "yes",
        }),
      })
    );
    expect(badRes.status).toBe(400);
    const badJson = await badRes.json();
    expect(badJson.error.code).toBe("VALIDATION_ERROR");
    expect(badJson.error.fields).toHaveProperty("display_name");
    expect(badJson.error.fields).toHaveProperty("timezone");
    expect(badJson.error.fields).toHaveProperty("theme");
    expect(badJson.error.fields).toHaveProperty("practice_mode");

    // DB unchanged
    const pool = getAppPool();
    const [uRows] = await pool.query<RowDataPacket[]>(
      "SELECT display_name, timezone FROM users WHERE id = ?",
      [userId]
    );
    expect(uRows[0].display_name).toBe("Initial User");

    // Unknown field rejected
    const massAssignRes = await settingsPatchHandler(
      new Request(`${env.APP_BASE_URL}/api/settings`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie,
        },
        body: JSON.stringify({
          display_name: "Valid Name",
          role: "admin",
        }),
      })
    );
    expect(massAssignRes.status).toBe(400);

    // Valid upsert when user_settings row did not previously exist
    const upsertRes = await settingsPatchHandler(
      new Request(`${env.APP_BASE_URL}/api/settings`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: env.APP_BASE_URL,
          cookie,
        },
        body: JSON.stringify({
          practice_mode: true,
        }),
      })
    );
    expect(upsertRes.status).toBe(200);
    const upsertJson = await upsertRes.json();
    expect(upsertJson.data.settings).toEqual({
      display_name: "Initial User",
      timezone: "UTC",
      theme: "dark",
      practice_mode: true,
    });
  });
});
