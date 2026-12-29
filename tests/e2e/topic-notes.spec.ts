import { test, expect } from "@playwright/test";

test("chooses both note sections and follows a topic down to a worked lesson", async ({ page }) => {
  await page.goto("/notes");
  const interview = page.getByRole("link", { name: /Interview Question Notes/ });
  await expect(interview).toContainText("12 notes");
  await interview.click();
  await expect(page.getByRole("searchbox", { name: "Search notes" })).toBeVisible();
  await page.goto("/notes");
  const topics = page.getByRole("link", { name: /SQL Topic Notes/ });
  await expect(topics).toContainText("113 notes");
  await topics.click();
  await page.locator('main a[href="/notes/topics/foundations"]').last().click();
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Relational model" }).click();
  await page.locator('section a[href="/notes/topics/foundations/relational-model/tables"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tables, rows and columns");
  const crumbs = page.getByRole("navigation", { name: "Breadcrumbs" });
  await expect(crumbs).toContainText("Relational model");
  await expect(page.getByRole("table", { name: /Harder example/ })).toBeVisible();
  const steps = page.getByRole("navigation", { name: "Concept navigation" });
  await steps.getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL("/notes/topics/foundations/relational-model/keys");
  await steps.getByRole("link", { name: /Previous/ }).click();
  await expect(page).toHaveURL("/notes/topics/foundations/relational-model/tables");
  await crumbs.getByRole("link", { name: /Foundations/ }).click();
  await expect(page).toHaveURL("/notes/topics/foundations");
});

test("searches by keyword and navigates the active branch using the keyboard", async ({ page }) => {
  await page.goto("/notes/topics/foundations/relational-model/tables");
  const open = page.getByRole("button", { name: "Browse topics" });
  const compact = await open.isVisible();
  if (compact) await open.click();
  const tree = page.getByRole("navigation", { name: compact ? "Mobile topic tree" : "Topic tree" });
  await expect(tree.locator('a[aria-current="page"]')).toBeVisible();
  const branch = tree.locator("summary").filter({ hasText: "Relational model" });
  await branch.press("Enter");
  await expect(tree.locator('a[aria-current="page"]')).toBeHidden();
  await branch.press("Space");
  await expect(tree.locator('a[aria-current="page"]')).toBeVisible();
  const search = tree.getByRole("searchbox");
  await search.fill("no such concept");
  await expect(tree.getByRole("link")).toHaveCount(0);
  await search.fill("referential");
  const hit = tree.getByRole("link", { name: /Primary and foreign keys/ });
  await expect(hit).toContainText("Foundations / Relational model");
  await hit.click();
  await expect(page).toHaveURL("/notes/topics/foundations/relational-model/keys");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("opens the original core URL in sequence and returns to the topic hierarchy", async ({ page }) => {
  await page.goto("/notes/topics/foundations/query-basics/statement-categories");
  await page.locator('a[rel="next"]').click();
  await expect(page).toHaveURL("/notes/sql-execution-order");
  await expect(page.getByRole("heading", { name: "Worked example" })).toBeVisible();
  await page.locator('a[rel="next"]').click();
  await expect(page).toHaveURL("/notes/topics/select/projection/choosing-columns");
  await expect(page.getByRole("navigation", { name: "Breadcrumbs" })).toContainText("SELECT");
});

test("shows the table schema, filter and matching rows together in the BETWEEN lesson", async ({ page }) => {
  await page.goto("/notes/topics/filtering/predicates/between");
  const example = page.locator("#picture-it");
  const salaries = example.getByRole("table", { name: "salaries source rows" });
  await expect(salaries.getByRole("columnheader", { name: /salary Annual pay DECIMAL/ })).toBeVisible();
  await expect(salaries.getByRole("row")).toHaveCount(5);
  await expect(example.getByRole("region", { name: "basic SQL", exact: true })).toContainText("WHERE salary BETWEEN 82000 AND 90000");
  const result = example.getByRole("table", { name: "Basic example output" });
  await expect(result.getByRole("row")).toHaveCount(3);
  await expect(result).toContainText("82000.00");
  await expect(result).toContainText("88000.00");
  await expect(result).not.toContainText("72000.00");
  await expect(result).not.toContainText("95000.00");
  await expect(example).toContainText("exactly the lower limit");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth + 1),
  );
});
