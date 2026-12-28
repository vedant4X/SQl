import { test, expect } from "@playwright/test";

test.describe("Curriculum & Topic Pages (Phase 4 E2E)", () => {
  test("renders /curriculum with 10 open levels and 3 active modules", async ({ page }) => {
    await page.goto("/curriculum");

    // Check headings
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("SQL Learning Path");
    await expect(page.getByText("OPEN CURRICULUM", { exact: true })).toBeVisible();
    await expect(page.getByText("120 Interactive Problems")).toBeVisible();

    // Check active topic titles
    await expect(page.locator("h3:has-text('SQL & SELECT Basics')")).toBeVisible();
    await expect(page.locator("h3:has-text('WHERE & Logical Operators')")).toBeVisible();
    await expect(page.locator("h3:has-text('DISTINCT Deduplication')")).toBeVisible();

    // Verify 10 levels are listed
    for (let i = 1; i <= 10; i++) {
      const levelLabel = i < 10 ? `Level 0${i}` : `Level ${i}`;
      await expect(page.getByText(levelLabel).first()).toBeVisible();
    }
  });

  test("navigates from /curriculum to /curriculum/select-basics and back", async ({ page }) => {
    await page.goto("/curriculum");

    // Click on link to select-basics with navigation wait
    await Promise.all([
      page.waitForURL("**/curriculum/select-basics"),
      page.locator('a[href="/curriculum/select-basics"]').first().click(),
    ]);

    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("SQL & SELECT Basics");

    // Verify 40 problems are present
    const problemLinks = page.locator('a[href^="/practice/"]');
    await expect(problemLinks).toHaveCount(40);

    // Verify first question
    await expect(page.getByText("Browse All Corporate Departments")).toBeVisible();

    // Verify back to curriculum link with navigation wait
    await Promise.all([
      page.waitForURL("**/curriculum"),
      page.getByRole("link", { name: /Back to Curriculum/i }).click(),
    ]);

    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("SQL Learning Path");
  });

  test("renders /curriculum/where-filtering with 40 questions", async ({ page }) => {
    await page.goto("/curriculum/where-filtering");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("WHERE & Logical Operators");

    const problemLinks = page.locator('a[href^="/practice/"]');
    await expect(problemLinks).toHaveCount(40);

    await expect(page.getByText("#41", { exact: true })).toBeVisible();
    await expect(page.getByText("Filter Employees by Department ID")).toBeVisible();
  });

  test("renders /curriculum/distinct with 40 questions", async ({ page }) => {
    await page.goto("/curriculum/distinct");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("DISTINCT Deduplication");

    const problemLinks = page.locator('a[href^="/practice/"]');
    await expect(problemLinks).toHaveCount(40);

    await expect(page.getByText("Unique Customer Cities")).toBeVisible();
  });

  test("renders 404 page for nonexistent topic slug", async ({ page }) => {
    await page.goto("/curriculum/completely-unknown-topic");
    await expect(page.getByText("Page Not Found")).toBeVisible();
  });
});
