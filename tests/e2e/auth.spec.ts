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
      const conn = await getAppConnection();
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

  test("1. User can register a new account, merge guest playground, and is redirected to /dashboard", async ({ page, context }) => {
    // Set a guest_id cookie and insert a guest playground row to verify DB merge on registration (Section 11B)
    const guestUuid = crypto.randomUUID();
    const playgroundId = crypto.randomUUID();
    const schemaName = `play_${crypto.randomBytes(6).toString("hex")}`;
    const conn = await getAppConnection();
    await conn.query(
      "INSERT INTO playgrounds (id, owner_type, owner_id, schema_name, created_at, last_used_at) VALUES (?, 'guest', ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))",
      [playgroundId, guestUuid, schemaName]
    );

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

    // Verify session cookie was set with HttpOnly + SameSite=Lax
    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === "quro_session");
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);
    expect(sessionCookie?.sameSite).toBe("Lax");

    // Verify guest_id cookie was cleared by guest merge
    const guestCookie = cookies.find((c) => c.name === "guest_id");
    expect(guestCookie?.value || "").not.toBe(guestUuid);

    // Verify DB playground row was reassigned to the newly registered user
    const [pgRows] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT owner_type, owner_id FROM playgrounds WHERE id = ?",
      [playgroundId]
    );
    expect(pgRows.length).toBe(1);
    expect(pgRows[0].owner_type).toBe("user");
    expect(pgRows[0].owner_id).not.toBe(guestUuid);
    await conn.query("DELETE FROM playgrounds WHERE id = ?", [playgroundId]);
    await conn.end();
  });

  test("2. User can log in with username and password, check /api/auth/me, and log out cleanly", async ({ page, context }) => {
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

    // Verify authenticated /api/auth/me
    const meBefore = await page.evaluate(async () => {
      const r = await fetch("/api/auth/me");
      return r.json();
    });
    expect(meBefore.data.user.username).toBe(user.username);

    // Log out via POST /api/auth/logout and verify session invalidated
    const logoutStatus = await page.evaluate(async () => {
      const r = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      return r.status;
    });
    expect(logoutStatus).toBe(200);

    const meAfter = await page.evaluate(async () => {
      const r = await fetch("/api/auth/me");
      return r.json();
    });
    expect(meAfter.data.user).toBeNull();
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

  test("4. Forgot and reset password flow invalidates active sessions", async ({ page, context }) => {
    // Sign in first to hold an active session before resetting password
    await context.clearCookies();
    await page.goto("/login");
    await page.fill("#identifier", user.email);
    await page.fill("#password", user.initialPassword);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*dashboard/);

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

    // Verify previously active session was invalidated by reset
    const meAfterReset = await page.evaluate(async () => {
      const r = await fetch("/api/auth/me");
      return r.json();
    });
    expect(meAfterReset.data.user).toBeNull();
  });

  test("5. Can log in with updated password and triggers guest merge", async ({ page, context }) => {
    await context.clearCookies();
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

    await page.goto("/login");
    await page.fill("#identifier", user.email);
    await page.fill("#password", user.updatedPassword);

    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*dashboard/);

    const cookies = await context.cookies();
    const guestCookie = cookies.find((c) => c.name === "guest_id");
    expect(guestCookie?.value || "").not.toBe(guestUuid);
  });
});
