import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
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

test.describe("Dashboard Real Data, Solutions & Redirects E2E", () => {
  test("Signed-out visitors to /dashboard are redirected to /login", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop") return;

    await context.clearCookies();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("Displays real XP, level, streak, accuracy, attempts, saved questions, recommendations, and /api/solutions viewer in dark & light themes", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop" && testInfo.project.name !== "mobile") {
      return;
    }

    test.setTimeout(60000);

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    const unique = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const email = `dash_e2e_${unique}@example.com`;
    const username = `de2e_${unique}`.slice(0, 24);
    const displayName = "Ada Dashboard";

    try {
      await context.clearCookies();
      await page.goto("/register");
      await page.fill("#email", email);
      await page.fill("#displayName", displayName);
      await page.fill("#username", username);
      await page.fill("#password", "Password123!");
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/\/dashboard$/);

      const origin = new URL(page.url()).origin;

      // 1. Bookmark a question via existing API and submit 1 wrong + 1 right query
      const saveRes = await page.request.post("/api/questions/select-airline-destinations/save", {
        headers: { Origin: origin, "Content-Type": "application/json" },
        data: {},
      });
      expect(saveRes.ok()).toBe(true);

      const wrongSubmit = await page.request.post("/api/questions/select-all-departments/submit", {
        headers: { Origin: origin, "Content-Type": "application/json" },
        data: {
          query: "SELECT 1 AS wrong_col",
          submissionId: crypto.randomUUID(),
        },
      });
      expect(wrongSubmit.ok()).toBe(true);

      const solvedQuery = "SELECT department_id, name FROM departments;";
      const rightSubmit = await page.request.post("/api/questions/select-all-departments/submit", {
        headers: { Origin: origin, "Content-Type": "application/json" },
        data: {
          query: solvedQuery,
          submissionId: crypto.randomUUID(),
        },
      });
      expect(rightSubmit.ok()).toBe(true);
      const rightJson = await rightSubmit.json();
      expect(rightJson.verdict).toBe("correct");

      // 2. Reload /dashboard and verify all live stats + solutions + saved + recommendations
      await page.reload();

      await expect(page.getByTestId("stat-total-xp")).toContainText("20");
      await expect(page.getByTestId("stat-level")).toContainText("1");
      await expect(page.getByTestId("stat-streak")).toContainText("1");
      await expect(page.getByTestId("stat-accuracy")).toContainText("50%");
      await expect(page.getByTestId("stat-attempts")).toContainText("2");

      // Recommended next questions exclude already-solved 'select-all-departments'
      const recSection = page.getByTestId("recommended-questions");
      await expect(recSection).toBeVisible();
      await expect(
        recSection.locator('a[href="/practice/select-all-departments"]')
      ).toHaveCount(0);

      // Saved questions section shows bookmarked problem and supports removal
      const savedSection = page.getByTestId("saved-questions-panel");
      await expect(savedSection.locator('a[href="/practice/select-airline-destinations"]')).toBeVisible();

      // Your Solutions panel fetches /api/solutions and opens detail via /api/solutions/[questionId]
      const solutionsSection = page.getByTestId("solutions-panel");
      await expect(solutionsSection.locator('a[href="/practice/select-all-departments"]')).toBeVisible();

      await page.getByTestId("view-solution-select-all-departments").click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(solvedQuery);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      // Remove saved question via DELETE /api/questions/[slug]/save
      await savedSection.locator('button:has-text("Remove")').first().click();
      await expect(savedSection.locator('a[href="/practice/select-airline-destinations"]')).toHaveCount(0);

      // Verify WCAG 2AA contrast in both Dark & Light themes with zero overflow
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

      const darkAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(darkAxe.violations).toEqual([]);

      await page.locator('button[aria-label*="Switch to light theme"]').click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      const lightAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(lightAxe.violations).toEqual([]);

      expect(consoleErrors).toEqual([]);
    } finally {
      const conn = await getAppConnection();
      await conn.query("DELETE FROM users WHERE email_normalized = ?", [email.toLowerCase()]);
      await conn.end();
    }
  });
});
