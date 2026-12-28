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

test.describe("Admin Console & Access Controls E2E (Guest, User, Admin)", () => {
  test("verifies /admin access as guest, non-admin user, and admin with screenshots and audit deletion", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop") {
      return;
    }

    test.setTimeout(90000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    const screenshotsDir = path.resolve(process.cwd(), "artifacts/screenshots");
    fs.mkdirSync(screenshotsDir, { recursive: true });

    const unique = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const regularEmail = `e2e_reg_${unique}@example.com`;
    const regularUser = `reg_${unique}`.slice(0, 24);
    const adminEmail = `e2e_adm_${unique}@example.com`;
    const adminUsername = `adm_${unique}`.slice(0, 24);

    const createdEmails = [regularEmail, adminEmail];

    try {
      // 1. GUEST CHECK: visiting /admin redirects to /login and navbar has no Admin link
      await context.clearCookies();
      await page.goto("/admin");
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.locator("#identifier")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("link", { name: /^Admin$/i })).toHaveCount(0);
      await page.screenshot({
        path: path.join(screenshotsDir, "admin-guest-redirect.png"),
        fullPage: false,
        caret: "initial",
      });

      // 2. NON-ADMIN USER CHECK: register regular user, create playground + submission, visit /admin -> 403 Forbidden
      await page.goto("/register");
      await page.fill("#email", regularEmail);
      await page.fill("#displayName", "Regular Learner");
      await page.fill("#username", regularUser);
      await page.fill("#password", "Password123!");
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/\/dashboard$/);

      const origin = new URL(page.url()).origin;
      const provRes = await page.request.post("/api/playground/provision", {
        headers: { Origin: origin, "Content-Type": "application/json" },
        data: {},
      });
      expect(provRes.ok()).toBe(true);
      const provJson = await provRes.json();
      const targetPgId = provJson.data.sandbox.id as string;

      const conn = await getAppConnection();
      let targetSchemaName = "";
      try {
        const [pgRows] = await conn.query(
          "SELECT schema_name FROM playgrounds WHERE id = ? LIMIT 1",
          [targetPgId]
        );
        targetSchemaName = String((pgRows as Array<{ schema_name: string }>)[0].schema_name);
      } finally {
        await conn.end();
      }
      expect(targetSchemaName).toMatch(/^play_/);

      const subRes = await page.request.post("/api/questions/select-all-departments/submit", {
        headers: { Origin: origin, "Content-Type": "application/json" },
        data: {
          query: "SELECT department_id, name FROM departments;",
          submissionId: crypto.randomUUID(),
        },
      });
      expect(subRes.ok()).toBe(true);

      await page.goto("/admin");
      await expect(page.getByTestId("admin-forbidden")).toBeVisible();
      await expect(page.getByTestId("admin-forbidden")).toContainText("Admin Privileges Required");
      await expect(page.getByRole("link", { name: /^Admin$/i })).toHaveCount(0);
      await page.screenshot({
        path: path.join(screenshotsDir, "admin-user-forbidden.png"),
        fullPage: false,
      });

      // Log out regular user
      await page.getByTestId("nav-logout-btn").click();
      await expect(page).toHaveURL(/\/$/);

      // 3. ADMIN USER CHECK: register second user, promote in local DB, verify Admin nav + UI + deletion + audit log
      await page.goto("/register");
      await page.fill("#email", adminEmail);
      await page.fill("#displayName", "Admin Operator");
      await page.fill("#username", adminUsername);
      await page.fill("#password", "Password123!");
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/\/dashboard$/);

      const promoConn = await getAppConnection();
      try {
        await promoConn.query(
          "UPDATE users SET role = 'admin', updated_at = UTC_TIMESTAMP(3) WHERE email_normalized = ?",
          [adminEmail.toLowerCase()]
        );
      } finally {
        await promoConn.end();
      }

      await page.reload();
      await expect(page.getByRole("link", { name: /^Admin$/i })).toBeVisible();
      await page.getByRole("link", { name: /^Admin$/i }).click();
      await expect(page).toHaveURL(/\/admin$/);

      await expect(page.getByTestId("admin-stat-users")).toBeVisible();
      await expect(page.getByTestId("admin-stat-playgrounds")).toBeVisible();

      // Lookup regular user & submission
      await page.getByTestId("admin-user-search-input").fill(regularEmail);
      await page.getByTestId("admin-user-search-btn").click();
      await expect(page.getByTestId(`admin-user-row-${regularEmail}`)).toBeVisible();

      await page.getByTestId("admin-sub-search-input").fill(regularEmail);
      await page.getByTestId("admin-sub-search-btn").click();
      await expect(page.getByTestId("admin-submissions-section")).toContainText(
        "select-all-departments"
      );

      // Verify target playground row & delete with typed confirmation
      await expect(page.getByTestId(`admin-pg-row-${targetSchemaName}`)).toBeVisible();

      // Dark mode screenshot + Axe audit before deletion
      const darkAxe = await new AxeBuilder({ page }).analyze();
      expect(darkAxe.violations).toEqual([]);
      await page.screenshot({
        path: path.join(screenshotsDir, "admin-desktop-dark.png"),
        fullPage: true,
        caret: "initial",
      });

      // Perform confirmed deletion
      await page.getByTestId(`admin-pg-delete-${targetSchemaName}`).click();
      await expect(page.getByTestId("admin-confirm-schema-input")).toBeVisible();
      await page.getByTestId("admin-confirm-schema-input").fill(targetSchemaName);
      await page.getByTestId("admin-confirm-delete-btn").click();

      await expect(page.getByTestId("admin-status-banner")).toContainText(targetSchemaName);
      await expect(page.getByTestId(`admin-pg-row-${targetSchemaName}`)).toHaveCount(0);
      await expect(page.getByTestId(`admin-audit-row-${targetPgId}`)).toBeVisible();

      // Switch to light theme & verify Axe WCAG AA + screenshot
      const themeBtn = page.getByRole("button", { name: "Switch to light theme", exact: true });
      await themeBtn.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      const lightAxe = await new AxeBuilder({ page }).analyze();
      expect(lightAxe.violations).toEqual([]);
      await page.screenshot({
        path: path.join(screenshotsDir, "admin-desktop-light.png"),
        fullPage: true,
        caret: "initial",
      });

      // Mobile viewport screenshot
      await page.setViewportSize({ width: 375, height: 812 });
      await page.screenshot({
        path: path.join(screenshotsDir, "admin-mobile-light.png"),
        fullPage: false,
        caret: "initial",
      });

      expect(consoleErrors).toEqual([]);
    } finally {
      const cleanupConn = await getAppConnection();
      try {
        await cleanupConn.query("DELETE FROM users WHERE email_normalized IN (?)", [
          createdEmails.map((e) => e.toLowerCase()),
        ]);
      } finally {
        await cleanupConn.end();
      }
    }
  });
});
