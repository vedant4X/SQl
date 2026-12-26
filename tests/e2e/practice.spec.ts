import { test, expect } from "@playwright/test";

test.describe("Practice IDE & Judge (Phase 5 E2E)", () => {
  test("1. Renders /practice/[slug] with problem, editor, and schema explorer", async ({ page, isMobile }) => {
    await page.goto("/practice/select-all-departments");

    // Check title, problem number, and problem description
    await expect(page.getByTestId("practice-problem-number")).toHaveText("#1");
    await expect(page.getByRole("heading", { name: "#1 Browse All Corporate Departments" })).toBeVisible();
    await expect(page.getByText("Level 1", { exact: true })).toBeVisible();

    if (isMobile) {
      await page.getByRole("button", { name: /Problem & Hints/i }).click();
    }
    await expect(page.getByText("Dataset: employeedb", { exact: false })).toBeVisible();

    // Check buttons
    if (isMobile) {
      await page.getByRole("button", { name: /Editor & Results/i }).click();
    }
    await expect(page.getByTestId("run-query-btn")).toBeVisible();
    await expect(page.getByTestId("submit-query-btn")).toBeVisible();
  });

  test("2. Guest can run query against sample dataset and view output table", async ({ page, isMobile }) => {
    await page.goto("/practice/select-all-departments");

    // If mobile, ensure editor tab is selected
    if (isMobile) {
      await page.getByRole("button", { name: /Editor & Results/i }).click();
    }

    // Switch to plain mode to input valid query
    const modeBtn = page.getByRole("button", { name: /Plain Mode/i });
    if (await modeBtn.isVisible()) {
      await modeBtn.click();
    }

    const textarea = page.getByTestId("sql-fallback-textarea");
    await expect(textarea).toBeVisible();
    await textarea.fill("SELECT department_id, name FROM departments ORDER BY department_id ASC;");

    // Click Run (Sample)
    const runBtn = page.getByTestId("run-query-btn");
    await runBtn.click();

    // Verify sample query executed successfully
    await expect(page.getByText("Sample Query Executed Successfully")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Engineering")).toBeVisible();
    await expect(page.getByText("Finance")).toBeVisible();
  });

  test("3. Guest clicking submit is prompted with account requirement modal", async ({ page, isMobile }) => {
    await page.goto("/practice/select-all-departments");

    if (isMobile) {
      await page.getByRole("button", { name: /Editor & Results/i }).click();
    }

    // Click Submit
    const submitBtn = page.getByTestId("submit-query-btn");
    await submitBtn.click();

    // Check guest modal appears
    await expect(page.getByText("Submission Requires Account")).toBeVisible();
    await expect(page.getByRole("link", { name: "Create Account" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible();
  });

  test("4. Plain mode fallback textarea allows editing and running query", async ({ page, isMobile }) => {
    await page.goto("/practice/select-all-departments");

    if (isMobile) {
      await page.getByRole("button", { name: /Editor & Results/i }).click();
    }

    // Toggle to Plain Mode
    const modeBtn = page.getByRole("button", { name: /Plain Mode/i });
    if (await modeBtn.isVisible()) {
      await modeBtn.click();
    }

    const textarea = page.getByTestId("sql-fallback-textarea");
    await expect(textarea).toBeVisible();
    await textarea.fill("SELECT department_id, name FROM departments;");

    // Run query via plain mode
    await page.getByTestId("run-query-btn").click();
    await expect(page.getByText("Sample Query Executed Successfully")).toBeVisible({ timeout: 15000 });
  });

  test("5. Schema preview modal displays table sample rows", async ({ page, isMobile }) => {
    await page.goto("/practice/select-all-departments");

    // On mobile, switch to Schema tab
    if (isMobile) {
      await page.getByRole("button", { name: "Schema", exact: true }).click();
    } else {
      // On tablet, check if drawer button is visible
      const drawerBtn = page.getByRole("button", { name: /Schema/i });
      if (await drawerBtn.first().isVisible() && !(await page.getByText("departments", { exact: true }).isVisible())) {
        await drawerBtn.first().click();
      }
    }

    // Find and click Preview button on departments table
    const previewBtn = page.getByRole("button", { name: /Preview/i }).first();
    await expect(previewBtn).toBeVisible({ timeout: 10000 });
    await previewBtn.click();

    // Check modal opens and displays rows
    await expect(page.getByText("Preview: departments", { exact: false })).toBeVisible();
    await expect(page.getByText("Engineering")).toBeVisible({ timeout: 10000 });

    // Close preview modal
    const closeBtn = page.locator("button:has(svg.lucide-x)");
    if (await closeBtn.first().isVisible()) {
      await closeBtn.first().click();
    }
  });

  test("6. Authenticated user can submit solution, pass tests, and trigger solve burst", async ({ page, isMobile }) => {
    // 1. Register a test user
    const username = `u_${Date.now().toString(36)}`;
    const email = `test_${Date.now()}@practice-test.dev`;
    const password = "ValidPassword123!";

    await page.goto("/register");
    await page.fill("#displayName", "Practice Tester");
    await page.fill("#username", username);
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click('button[type="submit"]');
    await page.waitForURL("/dashboard", { timeout: 15000 });

    // 2. Navigate to practice page
    await page.goto("/practice/select-all-departments");

    if (isMobile) {
      await page.getByRole("button", { name: /Editor & Results/i }).click();
    }

    // 3. Switch to plain mode to reliably fill the exact reference query in tests
    const modeBtn = page.getByRole("button", { name: /Plain Mode/i });
    if (await modeBtn.isVisible()) {
      await modeBtn.click();
    }

    const textarea = page.getByTestId("sql-fallback-textarea");
    await textarea.fill("SELECT department_id, name FROM departments ORDER BY department_id ASC;");

    // 4. Submit
    await page.getByTestId("submit-query-btn").click();

    // 5. Verify accepted status, problem number in results, and XP award
    await expect(page.getByText("Accepted (All 3 Tests Passed)")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("results-problem-label")).toContainText("#1");
    await expect(page.getByTestId("results-problem-label")).toContainText("Browse All Corporate Departments");
    await expect(page.getByText("+20 XP")).toBeVisible();

    // 6. Verify solve burst element is triggered
    const burst = page.locator('[data-testid="solve-burst"], [data-testid="solve-burst-reduced"]');
    await expect(burst.first()).toBeAttached();

    // 7. Reload page and verify last correct query is restored and Solved badge persists
    await page.reload();
    await expect(page.getByText("Solved", { exact: true })).toBeVisible();
    if (isMobile) {
      await page.getByRole("button", { name: /Editor & Results/i }).click();
    }
    const modeBtnAfter = page.getByRole("button", { name: /Plain Mode/i });
    if (await modeBtnAfter.isVisible()) {
      await modeBtnAfter.click();
    }
    await expect(page.getByTestId("sql-fallback-textarea")).toHaveValue(
      "SELECT department_id, name FROM departments ORDER BY department_id ASC;"
    );
  });
});
