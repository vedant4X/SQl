import { expect, test } from "@playwright/test";

test("account lookup can retry without shifting the navbar or flashing guest links", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  let respond!: () => void;
  const pending = new Promise<void>((resolve) => { respond = resolve; });
  let attempts = 0;
  await page.route("**/api/auth/me", async (route) => {
    await pending;
    if (++attempts === 1) {
      await route.fulfill({ status: 503 });
      return;
    }
    await route.fulfill({
      json: { ok: true, data: { user: { displayName: "A signed-in learner", role: "admin" }, googleSignIn: true } },
    });
  });
  await page.goto("/");
  const theme = page.getByRole("group", { name: "Theme mode" });
  const before = await theme.boundingBox();
  await expect(page.locator('header a[href="/login"]')).toHaveCount(0);
  respond();
  await page.getByRole("button", { name: "Retry account status" }).click();
  await expect(page.getByTestId("nav-user-name")).toHaveText("A signed-in learner");
  await expect(page.locator('header nav a[href="/admin"]')).toBeVisible();
  expect(await theme.boundingBox()).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);
});
