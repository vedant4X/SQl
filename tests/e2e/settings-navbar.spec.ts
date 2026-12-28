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

test.describe("Session-Aware Navbar & Settings Page E2E", () => {
  test("Guest navbar hides session controls and /settings redirects unauthenticated visitors", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop" && testInfo.project.name !== "mobile") {
      return;
    }

    await context.clearCookies();
    await page.goto("/");

    if (testInfo.project.name === "desktop") {
      await expect(page.locator('header a[href="/register"]')).toBeVisible();
      await expect(page.locator('header a[href="/login"]')).toBeVisible();
      await expect(page.getByTestId("nav-logout-btn")).toHaveCount(0);
      await expect(page.getByTestId("nav-user-name")).toHaveCount(0);
      await expect(page.locator('header nav a[href="/dashboard"]')).toHaveCount(0);
    } else {
      await page.locator('button[aria-label="Open mobile navigation menu"]').click();
      const drawer = page.getByRole("dialog", { name: "Mobile Navigation Menu" });
      await expect(drawer.locator('a[href="/register"]')).toBeVisible();
      await expect(drawer.locator('a[href="/login"]')).toBeVisible();
      await expect(drawer.getByTestId("mobile-nav-logout-btn")).toHaveCount(0);
    }

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("Authenticated navbar displays name/dashboard/logout, updates via /settings with validation & a11y, and logs out cleanly", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop" && testInfo.project.name !== "mobile") {
      return;
    }

    test.setTimeout(60000);

    let expectValidation400 = false;
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        if (expectValidation400 && msg.text().includes("status of 400")) {
          return;
        }
        consoleErrors.push(msg.text());
      }
    });

    const unique = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const email = `navset_${unique}@example.com`;
    const username = `nav_${unique}`.slice(0, 24);
    const initialDisplayName = "Ada Lovelace";
    const updatedDisplayName = "Ada Byron";

    try {
      // Register via UI
    await context.clearCookies();
    await page.goto("/register");
    await page.fill("#email", email);
    await page.fill("#displayName", initialDisplayName);
    await page.fill("#username", username);
    await page.fill("#password", "Password123!");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard$/);

    // 1. Verify Navbar reflects signed-in session
    if (testInfo.project.name === "desktop") {
      await expect(page.getByTestId("nav-user-name")).toHaveText(initialDisplayName);
      await expect(page.locator('header nav a[href="/dashboard"]')).toBeVisible();
      await expect(page.getByTestId("nav-settings-link")).toBeVisible();
      await expect(page.getByTestId("nav-logout-btn")).toBeVisible();
      await expect(page.locator('header a[href="/register"]')).toHaveCount(0);

      await page.getByTestId("nav-settings-link").click();
    } else {
      await page.locator('button[aria-label="Open mobile navigation menu"]').click();
      const drawer = page.getByRole("dialog", { name: "Mobile Navigation Menu" });
      await expect(drawer.getByTestId("mobile-nav-user-name")).toHaveText(initialDisplayName);
      await expect(drawer.locator('a[href="/dashboard"]')).toBeVisible();
      await expect(drawer.getByTestId("mobile-nav-logout-btn")).toBeVisible();

      await drawer.locator('a[href="/settings"]').click();
    }

    await expect(page).toHaveURL(/\/settings$/);

    // 2. Verify validation rejects invalid display name cleanly
    expectValidation400 = true;
    await page.fill("#display_name", "X");
    await page.getByTestId("save-settings-btn").click();
    await expect(page.locator('main [role="alert"]')).toBeVisible();
    expectValidation400 = false;

    // Verify dark-theme /settings passes WCAG 2AA axe audit
    const darkAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(darkAxe.violations).toEqual([]);

    // 3. Save valid updates across all 4 fields
    await page.fill("#display_name", updatedDisplayName);
    await page.selectOption("#timezone", "Asia/Kolkata");
    await page.locator('input[type="radio"][name="theme"][value="light"]').check();
    await page.locator("#practice_mode").check();
    await page.getByTestId("save-settings-btn").click();

    await expect(page.locator('main [role="status"]')).toContainText(/settings have been saved/i);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // Navbar displays updated name
    if (testInfo.project.name === "desktop") {
      await expect(page.getByTestId("nav-user-name")).toHaveText(updatedDisplayName);
    }

    // Light-theme /settings passes WCAG 2AA axe audit
    const lightAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(lightAxe.violations).toEqual([]);

    // 4. Reload persists values from DB & theme cookie
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("#display_name")).toHaveValue(updatedDisplayName);
    await expect(page.locator("#timezone")).toHaveValue("Asia/Kolkata");
    await expect(page.locator('input[type="radio"][name="theme"][value="light"]')).toBeChecked();
    await expect(page.locator("#practice_mode")).toBeChecked();

    // Check overflow on mobile & desktop
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

    // 5. Log out via Navbar button
    if (testInfo.project.name === "desktop") {
      await page.getByTestId("nav-logout-btn").click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('header a[href="/register"]')).toBeVisible();
      await expect(page.getByTestId("nav-logout-btn")).toHaveCount(0);
    } else {
      await page.locator('button[aria-label="Open mobile navigation menu"]').click();
      await page.getByTestId("mobile-nav-logout-btn").click();
      await expect(page).toHaveURL(/\/$/);
      await page.locator('button[aria-label="Open mobile navigation menu"]').click();
      const drawer = page.getByRole("dialog", { name: "Mobile Navigation Menu" });
      await expect(drawer.locator('a[href="/register"]')).toBeVisible();
      await drawer.locator('button[aria-label="Close navigation menu"]').click();
    }

    // Session is revoked server-side
    const meJson = await page.evaluate(async () => {
      const r = await fetch("/api/auth/me");
      return r.json();
    });
    expect(meJson.data.user).toBeNull();
    expect(consoleErrors).toEqual([]);
    } finally {
      // Cleanup DB test user
      const conn = await getAppConnection();
      await conn.query("DELETE FROM users WHERE email_normalized = ?", [email.toLowerCase()]);
      await conn.end();
    }
  });
});
