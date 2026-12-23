import { test, expect } from "@playwright/test";

test("SQL diagram follows the selected clause without WebGPU", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  const demo = page.getByRole("region", { name: "Interactive SQL example" });
  await expect(demo.getByRole("status")).toContainText("Alice, Engineering");
  await expect(demo.locator(".wire")).toHaveCount(4);
  for (const [clause, output] of [
    ["WHERE", "Alice, 2021-03-15. Bob, 2022-06-01"],
    ["ORDER BY", "Carol, 2020-01-10. Alice, 2021-03-15"],
    ["GROUP BY", "1, 2. 2, 1. 3, 1"],
    ["JOIN", "David, Marketing"],
  ]) {
    const button = demo.getByRole("button", { name: clause });
    await button.focus();
    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(demo.locator("pre")).toContainText(clause);
    await expect(demo.getByRole("status")).toContainText(output);
    await expect(demo.locator(".solid").first()).toBeVisible();
  }
  await page.getByRole("button", { name: /College DB/ }).click();
  await expect(page.locator("#schema")).toContainText("course_id → courses.course_id");
  expect(errors).toEqual([]);
});

test("reduced motion keeps a still diagram when changing clauses", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "WHERE", exact: true }).click();
  await expect(page.locator("[data-block]")).toHaveCount(2);
  await expect(page.locator(".diagram canvas")).toBeHidden();
  await expect(page.locator(".solid").first()).toBeVisible();
});
