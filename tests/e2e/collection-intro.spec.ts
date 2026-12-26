import { expect, test, type Page } from "@playwright/test";

const hasIntro = (page: Page) => page.locator("html[data-cd-intro]");
const separation = (page: Page) =>
  page.locator(".stage").evaluate((stage) => {
    const center = (slot: number) => {
      const rect = stage.querySelector(`[data-slot="${slot}"]`)!.getBoundingClientRect();
      return rect.left + rect.width / 2;
    };
    return Math.abs(center(4) - center(0));
  });

test("entry starts stacked, pins the stage and only spreads forward", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(hasIntro(page)).toHaveCount(1);
  expect(await separation(page)).toBeLessThan(24);
  const top = await page.locator(".stage").evaluate((el) => el.getBoundingClientRect().top);
  await page.evaluate(() => scrollTo(0, Math.round(innerHeight * 0.4)));
  await expect.poll(() => separation(page)).toBeGreaterThan(70);
  const halfway = await separation(page);
  expect(await page.locator(".stage").evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(
    top,
    0
  );
  await page.evaluate(() => scrollTo(0, 10));
  expect(await separation(page)).toBeCloseTo(halfway, 0);
  await page.evaluate(() => scrollTo(0, Math.round(innerHeight * 0.8) + 45));
  await expect(hasIntro(page)).toHaveCount(0);
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(45, 0);
  const spread = await separation(page);
  expect(spread).toBeGreaterThan(halfway);
  await page.evaluate(() => scrollTo(0, 0));
  expect(await separation(page)).toBeCloseTo(spread, 0);
  await page.reload();
  await expect(hasIntro(page)).toHaveCount(0);
});

test("topic return uses the open gallery even if session storage was cleared", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(hasIntro(page)).toHaveCount(0);
  await page.getByRole("link", { name: "View problems" }).click();
  await expect(page.locator(".topic-disc")).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await page.getByRole("link", { name: "Back to gallery" }).click();
  await expect(page.locator(".stage")).toBeVisible();
  await expect(hasIntro(page)).toHaveCount(0);
  expect(await separation(page)).toBeGreaterThan(100);
});

test("reduced motion and deep links open directly in the final layout", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(hasIntro(page)).toHaveCount(0);
  expect(await separation(page)).toBeGreaterThan(100);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#datasets");
  await expect(hasIntro(page)).toHaveCount(0);
  await expect(page.locator("#datasets h2")).toBeInViewport();
});

test("the demo link releases the stack and reaches its target at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(hasIntro(page)).toHaveCount(1);
  await page.getByRole("link", { name: /Interactive SQL demo/ }).click();
  await expect(hasIntro(page)).toHaveCount(0);
  await expect(page.locator("#demo h1")).toBeInViewport();
});
