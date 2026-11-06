import { test, expect } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

function getLatestEmailCodeFor(targetEmail: string): string | null {
  const mailDir = path.join(process.cwd(), ".mail");
  if (!fs.existsSync(mailDir)) return null;
  const files = fs.readdirSync(mailDir).filter((f) => f.endsWith(".json"));
  if (files.length === 0) return null;
  // Sort descending by timestamp
  files.sort().reverse();
  for (const f of files) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(mailDir, f), "utf8"));
      if (data.to && data.to.toLowerCase() === targetEmail.toLowerCase()) {
        return data.code;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

test.describe.configure({ mode: "serial" });

test.describe("Auth Lifecycle E2E Tests (Section 6, 11B & 18)", () => {
  // Generate distinct credentials per test project run
  let user: {
    email: string;
    username: string;
    displayName: string;
    initialPassword: string;
    updatedPassword: string;
  };

  test.beforeAll(async ({}, testInfo) => {
    // Clear rate limits for local testing so concurrent browser projects don't hit the 10/hr IP limit
    try {
      const conn = await mysql.createConnection({
        host: process.env.MYSQL_HOST || "localhost",
        port: parseInt(process.env.MYSQL_PORT || "3306", 10),
        user: process.env.MYSQL_APP_USER || "quro_app_user",
        password: process.env.MYSQL_APP_PASSWORD || "8c3f7a9dbd20e51c0237edc6f3d98b69",
        database: process.env.MYSQL_APP_DATABASE || "quro_app",
        charset: "utf8mb4",
        timezone: "Z",
      });
      await conn.query("DELETE FROM rate_limits WHERE `key` LIKE '%127.0.0.1%'");
      await conn.end();
    } catch {
      // ignore
    }

    const projSlug = testInfo.project.name.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const rand = crypto.randomUUID().slice(0, 6);
    user = {
      email: `e2e_${projSlug}_${rand}@quro.test`,
      username: `u_${projSlug}_${rand}`,
      displayName: `Ada ${testInfo.project.name}`,
      initialPassword: "Password123!",
      updatedPassword: "UpdatedPassword456!",
    };
  });

  test("1. User can register a new account and is redirected to /dashboard", async ({ page, context }) => {
    // Set a guest_id cookie to test guest merge during registration (Section 11B)
    const guestUuid = crypto.randomUUID();
    await context.addCookies([
      {
        name: "guest_id",
        value: guestUuid,
        domain: "localhost",
        path: "/",
        httpOnly: true,
      },
    ]);

    await page.goto("/register");
    await expect(page).toHaveTitle(/Create Account/i);

    await page.fill("#email", user.email);
    await page.fill("#displayName", user.displayName);
    await page.fill("#username", user.username);
    await page.fill("#password", user.initialPassword);

    await page.click('button[type="submit"]');

    // Should redirect to dashboard
    await expect(page).toHaveURL(/.*dashboard/);

    // Verify session cookie was set
    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === "quro_session");
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);

    // Verify guest_id cookie was cleared by guest merge
    const guestCookie = cookies.find((c) => c.name === "guest_id");
    expect(guestCookie?.value || "").not.toBe(guestUuid);
  });

  test("2. User can log in with username and password", async ({ page, context }) => {
    // Clear session cookies first to simulate fresh sign in
    await context.clearCookies();

    await page.goto("/login");
    await expect(page).toHaveTitle(/Sign In/i);

    await page.fill("#identifier", user.username);
    await page.fill("#password", user.initialPassword);

    await page.click('button[type="submit"]');

    // Should redirect to dashboard
    await expect(page).toHaveURL(/.*dashboard/);

    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === "quro_session");
    expect(sessionCookie).toBeDefined();
  });

  test("3. Login shows error on invalid credentials", async ({ page, context }) => {
    await context.clearCookies();

    await page.goto("/login");
    await page.fill("#identifier", user.username);
    await page.fill("#password", "WrongPassword999!");

    await page.click('button[type="submit"]');

    // Error alert visible
    const alert = page.locator('form [role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/Invalid email\/username or password/i);
  });

  test("4. Forgot and reset password flow", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page).toHaveTitle(/Forgot Password/i);

    await page.fill("#email", user.email);
    await page.click('button[type="submit"]');

    // Confirmation message shown
    const statusBox = page.locator('main [role="status"]');
    await expect(statusBox).toBeVisible();
    await expect(statusBox).toContainText(/If that email is registered, a code was sent/i);

    // Wait briefly for file write and retrieve code
    await page.waitForTimeout(1000);
    const code = getLatestEmailCodeFor(user.email);
    expect(code).not.toBeNull();
    expect(code).toMatch(/^\d{6}$/);

    // Navigate to reset password page
    await page.goto(`/reset-password?email=${encodeURIComponent(user.email)}`);
    await expect(page).toHaveTitle(/Set New Password/i);

    await page.fill("#code", code!);
    await page.fill("#newPassword", user.updatedPassword);

    await page.click('button[type="submit"]');

    // Success confirmation
    const successStatus = page.locator('main [role="status"]');
    await expect(successStatus).toBeVisible();
    await expect(successStatus).toContainText(/Password reset successful/i);
  });

  test("5. Can log in with updated password", async ({ page, context }) => {
    await context.clearCookies();

    await page.goto("/login");
    await page.fill("#identifier", user.email);
    await page.fill("#password", user.updatedPassword);

    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*dashboard/);
  });
});
