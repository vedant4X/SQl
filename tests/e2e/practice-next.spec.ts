import { test, expect } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";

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

function formatUtcDateTime(date: Date): string {
  return date.toISOString().slice(0, 23).replace("T", " ");
}

async function getAppConnection() {
  return mysql.createConnection({
    ssl: getCliSslConfig(),
    host: process.env.MYSQL_HOST || "localhost",
    port: parseInt(process.env.MYSQL_PORT || "3306", 10),
    user: process.env.MYSQL_APP_USER || "quro_app_user",
    password: process.env.MYSQL_APP_PASSWORD || "",
    database: process.env.MYSQL_APP_DATABASE || "quro_app",
    charset: "utf8mb4",
    timezone: "Z",
  });
}

test.describe("Next Problem Button Gating E2E", () => {
  test("Next Problem button is only available after passing all test cases on Submit", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop") return;

    test.setTimeout(60000);

    const userId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const unique = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const email = `next_e2e_${unique}@example.com`;
    const now = new Date();
    const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const conn = await getAppConnection();
    try {
      await conn.query(
        `INSERT INTO users (id, email, email_normalized, display_name, role, password_hash, timezone, created_at, updated_at)
         VALUES (?, ?, ?, 'Next Flow Tester', 'user', 'dummy_hash', 'UTC', ?, ?)`,
        [userId, email, email.toLowerCase(), formatUtcDateTime(now), formatUtcDateTime(now)]
      );
      await conn.query(
        `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_seen_at, user_agent, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Playwright-Next-E2E', NULL)`,
        [
          sessionId,
          userId,
          tokenHash,
          formatUtcDateTime(now),
          formatUtcDateTime(expires),
          formatUtcDateTime(now),
        ]
      );

      await context.addCookies([
        {
          name: "quro_session",
          value: token,
          domain: "localhost",
          path: "/",
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);

      await page.goto("/practice/select-all-departments");
      await expect(page.getByTestId("practice-problem-number")).toHaveText("#1");
      await expect(page.getByRole("heading", { name: "#1 Browse All Corporate Departments" })).toBeVisible();

      // 1. Not available initially
      await expect(page.getByTestId("next-problem-btn")).toHaveCount(0);
      await expect(page.getByTestId("results-next-problem-btn")).toHaveCount(0);

      const modeBtn = page.getByRole("button", { name: /Plain Mode/i });
      if (await modeBtn.isVisible()) {
        await modeBtn.click();
      }
      const textarea = page.getByTestId("sql-fallback-textarea");
      await expect(textarea).toBeVisible();

      // 2. Run (Sample) succeeds, but Next Problem MUST still NOT be available
      await textarea.fill("SELECT department_id, name FROM departments ORDER BY department_id ASC;");
      await page.getByTestId("run-query-btn").click();
      await expect(page.getByText("Sample Query Executed Successfully")).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("next-problem-btn")).toHaveCount(0);
      await expect(page.getByTestId("results-next-problem-btn")).toHaveCount(0);

      // 3. Submit wrong query -> Next Problem MUST NOT be available, problem number still shown
      await textarea.fill("SELECT name FROM departments;");
      await page.getByTestId("submit-query-btn").click();
      await expect(page.getByText(/Wrong Answer/)).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("results-problem-label")).toContainText("#1");
      await expect(page.getByTestId("results-problem-label")).toContainText("Browse All Corporate Departments");
      await expect(page.getByTestId("next-problem-btn")).toHaveCount(0);
      await expect(page.getByTestId("results-next-problem-btn")).toHaveCount(0);

      // 4. Submit correct query (all 3 tests pass) -> Next Problem becomes available
      await textarea.fill("SELECT department_id, name FROM departments ORDER BY department_id ASC;");
      await page.getByTestId("submit-query-btn").click();
      await expect(page.getByText("Accepted (All 3 Tests Passed)")).toBeVisible({ timeout: 20000 });
      await expect(page.getByTestId("results-problem-label")).toContainText("#1");
      await expect(page.getByTestId("results-problem-label")).toContainText("Browse All Corporate Departments");

      await expect(page.getByTestId("next-problem-btn")).toBeVisible();
      const resultsNextBtn = page.getByTestId("results-next-problem-btn");
      await expect(resultsNextBtn).toBeVisible();

      // 5. Clicking Next Problem navigates to the next problem in the curriculum
      const nextHref = await resultsNextBtn.getAttribute("href");
      expect(nextHref).toMatch(/^\/practice\/[a-z0-9-]+$/);
      expect(nextHref).not.toBe("/practice/select-all-departments");

      await resultsNextBtn.click();
      await expect(page).toHaveURL(new RegExp(`${nextHref}$`), { timeout: 15000 });
      await expect(page.getByTestId("practice-problem-number")).toHaveText("#2");

      // Next problem starts gated until submitted & passed
      await expect(page.getByTestId("next-problem-btn")).toHaveCount(0);
      await expect(page.getByTestId("results-next-problem-btn")).toHaveCount(0);

      // 6. Revisiting the topic page puts the fresh problem (#2) at the top and solved problem (#1) at the bottom without changing problem numbers
      await page.goto("/curriculum/select-basics");
      const trackLinks = page.locator('.problem-tracks a[href^="/practice/"]');
      await expect(trackLinks).toHaveCount(40);
      await expect(trackLinks.first()).toHaveAttribute("href", "/practice/select-employee-names");
      await expect(trackLinks.first()).toContainText("#2");
      await expect(trackLinks.last()).toHaveAttribute("href", "/practice/select-all-departments");
      await expect(trackLinks.last()).toContainText("#1");
      await expect(trackLinks.last()).toContainText("Solved");
    } finally {
      await conn.query("DELETE FROM users WHERE id = ?", [userId]).catch(() => {});
      await conn.end();
    }
  });
});
