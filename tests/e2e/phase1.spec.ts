import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const screenshotDir = path.resolve(process.cwd(), "artifacts/screenshots");
fs.mkdirSync(screenshotDir, { recursive: true });

test.describe("Phase 1: Visual Design, Tokens, Motion, and Landing Page", () => {
  test("Landing page renders with zero console errors and valid structure", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    // Verify Brand Name
    const brandLinks = page.locator('header a[href="/"]');
    await expect(brandLinks.first()).toHaveText("Quro");

    // Verify Hero content
    await expect(page.locator("h1")).toContainText("Practice SQL Until It");
    await expect(page.locator("h1 .text-accent")).toHaveText("Clicks");

    // Verify 15 Datasets
    const datasetSection = page.locator("#datasets");
    await expect(datasetSection).toBeVisible();
    const datasetCards = datasetSection.locator(".rounded-card");
    expect(await datasetCards.count()).toBe(15);

    // Verify 10 Curriculum levels
    const levelCards = page.locator('text=/Level 0[1-9]|Level 10/');
    expect(await levelCards.count()).toBe(10);

    // Assert zero console errors
    expect(consoleErrors).toEqual([]);
  });

  test("Hero practice link opens the curriculum without a sample shortcut", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("link", { name: "Try a sample question", includeHidden: true })).toHaveCount(0);
    await page.getByRole("link", { name: "Start practicing", exact: true }).click();

    await expect(page).toHaveURL(/\/curriculum$/);
    await expect(page.getByRole("heading", { name: "SQL Learning Path" })).toBeVisible();
  });

  test("Hero slider navigation and slide counter updates", async ({ page }) => {
    await page.goto("/");

    const counter = page.locator('span[aria-live="polite"]');
    await expect(counter).toHaveText("01 — 03");

    // Click next slide
    const nextBtn = page.locator('button[aria-label="Next slide"]');
    await nextBtn.click();
    await expect(counter).toHaveText("02 — 03");

    // Click next again
    await nextBtn.click();
    await expect(counter).toHaveText("03 — 03");

    // Click prev
    const prevBtn = page.locator('button[aria-label="Previous slide"]');
    await prevBtn.click();
    await expect(counter).toHaveText("02 — 03");
  });

  test("Theme toggle updates data-theme attribute and quro_theme cookie", async ({ page, context }) => {
    await page.goto("/");

    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", "dark");

    // Click theme toggle
    const toggleBtn = page.locator('button[aria-label*="Switch to light theme"]');
    await toggleBtn.click();

    // Should now be light theme
    await expect(html).toHaveAttribute("data-theme", "light");

    // Check cookie
    const cookies = await context.cookies();
    const themeCookie = cookies.find((c) => c.name === "quro_theme");
    expect(themeCookie?.value).toBe("light");

    // Toggle back to dark
    const darkToggleBtn = page.locator('button[aria-label*="Switch to dark theme"]');
    await darkToggleBtn.click();
    await expect(html).toHaveAttribute("data-theme", "dark");
  });

  test("Mute toggle updates state and localStorage", async ({ page }) => {
    await page.goto("/");

    const muteBtn = page.locator('button[aria-label*="Mute audio effects"]');
    await expect(muteBtn).toBeVisible();
    await muteBtn.click();

    // Now should be unmuted label
    const unmuteBtn = page.locator('button[aria-label*="Unmute audio effects"]');
    await expect(unmuteBtn).toBeVisible();

    const storedMute = await page.evaluate(() => localStorage.getItem("quro_mute"));
    expect(storedMute).toBe("true");
  });

  test("Legal pages (/privacy and /terms) load with 200 and no console errors", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // Test Privacy
    const privRes = await page.goto("/privacy");
    expect(privRes?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Privacy Policy");
    await expect(page.locator("text=quro_session")).toBeVisible();

    // Test Terms
    const termsRes = await page.goto("/terms");
    expect(termsRes?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Terms of Service");
    await expect(page.locator("text=Sandbox & Practice Acceptable Use")).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("Accessibility: zero critical axe violations on landing page", async ({ page }) => {
    await page.goto("/");
    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    const criticalViolations = axeResults.violations.filter(
      (v) => v.impact === "critical"
    );
    expect(criticalViolations).toEqual([]);
  });

  test("Capture responsive screenshots across breakpoints and themes", async ({ page }, testInfo) => {
    // Only capture from desktop project to avoid duplicated files
    if (testInfo.project.name !== "desktop") return;

    const viewports = [
      { name: "desktop-1440", width: 1440, height: 900 },
      { name: "tablet-768", width: 768, height: 1024 },
      { name: "mobile-375", width: 375, height: 667 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      // Landing Dark
      await page.goto("/");
      await page.evaluate(() => {
        document.documentElement.dataset.theme = "dark";
      });
      await page.screenshot({
        path: path.join(screenshotDir, `landing-${vp.name}-dark.png`),
        fullPage: false,
      });

      // Landing Light
      await page.evaluate(() => {
        document.documentElement.dataset.theme = "light";
      });
      await page.screenshot({
        path: path.join(screenshotDir, `landing-${vp.name}-light.png`),
        fullPage: false,
      });
    }

    // Privacy screenshot
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/privacy");
    await page.screenshot({
      path: path.join(screenshotDir, "privacy-desktop-dark.png"),
      fullPage: false,
    });

    // Terms screenshot
    await page.goto("/terms");
    await page.screenshot({
      path: path.join(screenshotDir, "terms-desktop-dark.png"),
      fullPage: false,
    });
  });
});

test.describe("Reduced Motion Invariants (14.2)", () => {
  test("Honors prefers-reduced-motion: reduce without animation failures", async ({ page }, testInfo) => {
    if (testInfo.project.name !== "reduced-motion") return;

    await page.goto("/");

    const prefersReduced = await page.evaluate(
      () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
    expect(prefersReduced).toBe(true);

    // Verify page renders cleanly
    await expect(page.locator("h1")).toBeVisible();
  });
});
