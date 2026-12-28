import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import bcrypt from "bcryptjs";

function loadLocalEnv() {
  for (const file of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx !== -1) {
        const k = trimmed.slice(0, eqIdx).trim();
        const v = trimmed.slice(eqIdx + 1).trim();
        if (!process.env[k]) process.env[k] = v;
      }
    }
  }
}

loadLocalEnv();

async function switchToPlainEditorIfNeeded(page: import("@playwright/test").Page) {
  const textarea = page.getByTestId("sql-fallback-textarea");
  const plainBtn = page.getByRole("button", { name: "Plain Mode" });
  await expect(textarea.or(plainBtn)).toBeVisible({ timeout: 15000 });
  if (!(await textarea.isVisible())) {
    await plainBtn.click({ timeout: 5000 }).catch(() => {});
  }
  await expect(textarea).toBeVisible();
}

async function openDbConn() {
  return mysql.createConnection({
    ssl: getCliSslConfig(),
    host: process.env.MYSQL_HOST || "localhost",
    port: parseInt(process.env.MYSQL_PORT || "3306", 10),
    user: process.env.MYSQL_ADMIN_USER || "root",
    password: process.env.MYSQL_ADMIN_PASSWORD || "",
    database: process.env.MYSQL_APP_DATABASE || "quro_app",
    timezone: "Z",
  });
}

async function cleanupGuestPlayground(guestId: string, userId?: string) {
  const conn = await openDbConn();
  try {
    const owners: Array<[string, string]> = [["guest", guestId]];
    if (userId) owners.push(["user", userId]);

    for (const [ownerType, ownerId] of owners) {
      const [rows] = await conn.query<mysql.RowDataPacket[]>(
        "SELECT id, schema_name, db_user FROM playgrounds WHERE owner_type = ? AND owner_id = ?",
        [ownerType, ownerId]
      );
      for (const row of rows) {
        if (row.db_user) {
          await conn.query("DROP USER IF EXISTS ?@'%'", [row.db_user]);
        }
        if (row.schema_name && /^play_[a-z0-9_]+$/i.test(String(row.schema_name))) {
          await conn.query(`DROP DATABASE IF EXISTS \`${row.schema_name}\``);
        }
        await conn.query("DELETE FROM playgrounds WHERE id = ?", [row.id]);
      }
    }

    if (userId) {
      await conn.query("DELETE FROM users WHERE id = ?", [userId]);
    }
    await conn.query("DELETE FROM rate_limits WHERE `key` LIKE 'playground:%'");
  } finally {
    await conn.end();
  }
}

test.describe("Interactive Playground Sandbox E2E", () => {
  test("Guest runs SQL, previews schema, cancels & confirms reset, preserves draft across reload, and merges safely on login", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop" && testInfo.project.name !== "mobile") {
      return;
    }

    test.setTimeout(90000);

    const guestId = crypto.randomUUID();
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    const userId = crypto.randomUUID();
    const userEmail = `pgmerge_${Date.now()}_${testInfo.project.name}@example.com`;
    const userPassword = "MergeTestPassword123!";
    const nowUtc = new Date();
    const futureAccountDraftTime = new Date(nowUtc.getTime() + 60_000)
      .toISOString()
      .slice(0, 23)
      .replace("T", " ");
    const createdStr = nowUtc.toISOString().slice(0, 23).replace("T", " ");

    const setupConn = await openDbConn();
    try {
      const hash = await bcrypt.hash(userPassword, 10);
      await setupConn.query(
        `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'Playground Merger', 'user', 'UTC', ?, ?)`,
        [userId, userEmail, userEmail.toLowerCase(), hash, createdStr, createdStr]
      );
      await setupConn.query(
        `INSERT INTO user_settings (user_id, practice_mode, theme, updated_at)
         VALUES (?, 0, 'dark', ?)`,
        [userId, createdStr]
      );
      // Newer account draft for select-all-departments (must NOT be overwritten by older guest localStorage)
      await setupConn.query(
        `INSERT INTO user_drafts (user_id, question_id, draft_text, updated_at)
         VALUES (?, 'select-all-departments', 'SELECT id, name FROM departments; -- newer account draft', ?)`,
        [userId, futureAccountDraftTime]
      );
    } finally {
      await setupConn.end();
    }

    try {
      await context.clearCookies();
      await context.addCookies([
        {
          name: "guest_id",
          value: guestId,
          url: "http://localhost:3100",
          httpOnly: true,
        },
      ]);

      await page.goto("/playground");
      await expect(page.getByText("Freeform SQL Playground")).toBeVisible();
      await expect(page.getByTestId("playground-quota-tables")).toContainText("0 / 5 tables");

      // 1. Execute default multi-statement script (CREATE TABLE notes + INSERT + SELECT)
      await page.getByTestId("run-query-btn").click();
      const resultsPanel = page.getByTestId("playground-results-panel");
      await expect(resultsPanel).toContainText("Welcome to Quro Playground!", { timeout: 15000 });
      await expect(page.getByTestId("playground-quota-tables")).toContainText("1 / 5 tables");
      await expect(page.getByTestId("playground-schema-panel")).toContainText("notes");

      // 2. Preview table inside SchemaExplorer modal
      await page.getByTestId("playground-schema-panel").getByRole("button", { name: /Preview/i }).click();
      const previewDialog = page.getByRole("dialog", { name: /Preview: notes/i });
      await expect(previewDialog).toBeVisible();
      await expect(previewDialog).toContainText("Welcome to Quro Playground!", { timeout: 10000 });
      await previewDialog.getByRole("button", { name: "Close table preview" }).click();
      await expect(previewDialog).toBeHidden();

      // 3. Verify zero overflow & WCAG 2AA compliance in Dark and Light themes
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

      const darkAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(darkAxe.violations).toEqual([]);

      await page.locator('button[aria-label*="Switch to light theme"]').click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      // Wait for CSS transition-colors on theme swap to complete before measuring contrast
      await page.waitForTimeout(450);
      const lightAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(lightAxe.violations).toEqual([]);

      // 4. Reset confirmation dialog: Cancel keeps tables intact, Confirm clears tables
      await page.getByTestId("playground-reset-btn").click();
      await expect(page.getByTestId("playground-reset-dialog")).toBeVisible();
      await page.getByTestId("playground-cancel-reset-btn").click();
      await expect(page.getByTestId("playground-reset-dialog")).toBeHidden();
      await expect(page.getByTestId("playground-quota-tables")).toContainText("1 / 5 tables");

      await page.getByTestId("playground-reset-btn").click();
      await page.getByTestId("playground-confirm-reset-btn").click();
      await expect(page.getByTestId("playground-quota-tables")).toContainText("0 / 5 tables", {
        timeout: 10000,
      });
      await expect(page.getByTestId("playground-schema-panel")).toContainText("No tables created yet");

      // 5. Recreate a guest table & write a playground SQL draft via plain fallback editor, then reload to confirm persistence
      await switchToPlainEditorIfNeeded(page);
      const customPlaygroundSql =
        "CREATE TABLE merged_box (id INT PRIMARY KEY, label VARCHAR(64));\nINSERT INTO merged_box VALUES (7, 'kept-on-login');\nSELECT * FROM merged_box;";
      await page.getByTestId("sql-fallback-textarea").fill(customPlaygroundSql);
      await page.getByTestId("run-query-btn").click();
      await expect(resultsPanel).toContainText("kept-on-login", { timeout: 15000 });

      await page.reload();
      await switchToPlainEditorIfNeeded(page);
      await expect(page.getByTestId("sql-fallback-textarea")).toHaveValue(customPlaygroundSql);

      // Seed an older localStorage draft for select-all-departments (older than account draft seeded above)
      await page.evaluate(() => {
        window.localStorage.setItem(
          "quro_draft_select-all-departments",
          JSON.stringify({
            text: "SELECT * FROM stale_guest_draft;",
            updatedAt: new Date(Date.now() - 120_000).toISOString(),
          })
        );
      });

      // 6. Log in and verify guest playground & drafts merged cleanly without overwriting newer account draft
      await page.goto("/login");
      await page.fill("#identifier", userEmail);
      await page.fill("#password", userPassword);
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/.*dashboard/);

      // Guest sandbox transferred -> /playground shows merged_box table, upgraded user table quota, and merged draft
      const expectedUserMaxTables = process.env.PLAYGROUND_USER_MAX_TABLES || "15";
      await page.goto("/playground");
      await expect(page.getByTestId("playground-quota-tables")).toContainText(
        `1 / ${expectedUserMaxTables} tables`
      );
      await expect(page.getByTestId("playground-schema-panel")).toContainText("merged_box");
      await switchToPlainEditorIfNeeded(page);
      await expect(page.getByTestId("sql-fallback-textarea")).toHaveValue(customPlaygroundSql);

      // Newer account draft for select-all-departments MUST still be intact
      await page.goto("/practice/select-all-departments");
      await switchToPlainEditorIfNeeded(page);
      await expect(page.getByTestId("sql-fallback-textarea")).toHaveValue(
        "SELECT id, name FROM departments; -- newer account draft"
      );

      expect(consoleErrors).toEqual([]);
    } finally {
      await cleanupGuestPlayground(guestId, userId);
    }
  });
});
