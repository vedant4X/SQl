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

const spacerHeight = (page: Page) =>
  page.locator(".collection-scroll").evaluate((el) => {
    const raw = getComputedStyle(el, "::after").height;
    return parseFloat(raw) || 0;
  });

test("starts stacked on every visit, reload at top, and in-app navigation to /", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);
  await expect(hasIntro(page)).toHaveCount(1);
  expect(await separation(page)).toBeLessThan(24);

  // Scroll down then back to top, reload, and confirm stacked again
  const travel = await spacerHeight(page);
  await page.evaluate((y) => scrollTo(0, y), Math.ceil(travel) + 80);
  await expect(hasIntro(page)).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => separation(page)).toBeLessThan(24);

  await page.reload();
  await expect(hasIntro(page)).toHaveCount(1);
  expect(await separation(page)).toBeLessThan(24);

  // In-app navigation to /curriculum and back via navbar logo starts stacked at top
  await page.locator('a[href="/curriculum"]:visible').first().click();
  await expect(page).toHaveURL(/\/curriculum$/);
  await expect(hasIntro(page)).toHaveCount(0);

  await page.locator('header a[href="/"]:visible').first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(hasIntro(page)).toHaveCount(1);
  await expect.poll(() => separation(page)).toBeLessThan(24);
});

test("spreads on scroll down, stays spread while scrolling up lower on page, and restacks at top", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);
  const travel = await spacerHeight(page);
  expect(travel).toBeGreaterThan(200);

  const stageTop = await page.locator(".stage").evaluate((el) => el.getBoundingClientRect().top);

  // Mid-travel spread inside pinned zone
  await page.evaluate((y) => scrollTo(0, y), Math.round(travel * 0.45));
  await expect.poll(() => separation(page)).toBeGreaterThan(55);
  const midSep = await separation(page);
  expect(await page.locator(".stage").evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(
    stageTop,
    0
  );

  // Past travel: fully spread and spacer remains permanent (no scrollY jump)
  await page.evaluate((y) => scrollTo(0, y), Math.ceil(travel) + 600);
  await expect(hasIntro(page)).toHaveCount(0);
  await expect.poll(() => separation(page)).toBeGreaterThan(midSep + 20);
  const fullSep = await separation(page);
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(Math.ceil(travel) + 600, 0);

  // Scroll UP while still below travel: must remain fully spread
  await page.evaluate((y) => scrollTo(0, y), Math.ceil(travel) + 180);
  await page.waitForTimeout(200);
  await expect(hasIntro(page)).toHaveCount(0);
  expect(await separation(page)).toBeCloseTo(fullSep, 0);

  // Scroll UP back into the pinned zone: restacks smoothly
  await page.evaluate((y) => scrollTo(0, y), Math.round(travel * 0.35));
  await expect.poll(() => separation(page)).toBeLessThan(fullSep - 20);
  await expect(hasIntro(page)).toHaveCount(1);

  // Scroll back to very top: fully restacked
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => separation(page)).toBeLessThan(24);
});

test("supports several down/up scroll cycles cleanly", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);
  const travel = await spacerHeight(page);

  for (let cycle = 0; cycle < 3; cycle++) {
    await page.evaluate((y) => scrollTo(0, y), Math.ceil(travel) + 120);
    await expect(hasIntro(page)).toHaveCount(0);
    await expect.poll(() => separation(page)).toBeGreaterThan(100);

    await page.evaluate(() => scrollTo(0, 0));
    await expect(hasIntro(page)).toHaveCount(1);
    await expect.poll(() => separation(page)).toBeLessThan(24);
  }
});

test("works regardless of cursor position (CD, empty space, navbar, outside window)", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);
  const travel = await spacerHeight(page);

  const cdBox = await page.locator('.jewel[data-slot="0"]').boundingBox();
  const headerBox = await page.locator("header").first().boundingBox();
  expect(cdBox).not.toBeNull();
  expect(headerBox).not.toBeNull();

  const points = [
    { name: "on CD", x: cdBox!.x + cdBox!.width / 2, y: cdBox!.y + cdBox!.height / 2 },
    { name: "empty space", x: 12, y: Math.round(cdBox!.y + cdBox!.height / 2) },
    { name: "navbar", x: headerBox!.x + headerBox!.width / 2, y: headerBox!.y + headerBox!.height / 2 },
    { name: "outside window", x: -20, y: -20 },
  ];

  // Moving mouse on CD while stacked must not activate tilt
  await page.mouse.move(points[0].x, points[0].y);
  await expect(page.locator(".jewel[data-tilting]")).toHaveCount(0);

  for (const pt of points) {
    await page.mouse.move(pt.x, pt.y);
    // Wheel down past travel
    await page.mouse.wheel(0, Math.ceil(travel) + 100);
    await expect(hasIntro(page), `spread failed with cursor ${pt.name}`).toHaveCount(0);
    await expect.poll(() => separation(page)).toBeGreaterThan(100);

    // Wheel back up to top
    await page.mouse.wheel(0, -(Math.ceil(travel) + 200));
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect.poll(() => separation(page)).toBeLessThan(24);
  }
});

test("keys do not break stack; arrow, topic number, and Inspect smooth-scroll to spread first; restacking clears inspect/tilt and rebuilds on current CDs", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);

  // Pressing Tab or ArrowDown does not force spread
  await page.keyboard.press("Tab");
  await expect(hasIntro(page)).toHaveCount(1);
  expect(await separation(page)).toBeLessThan(24);

  // Clicking Inspect while stacked smooth-scrolls to spread, then enters Inspect
  await page.getByRole("button", { name: "Inspect cover" }).click();
  await expect(page.getByRole("button", { name: "Show collection" })).toBeVisible();
  await expect(page.locator(".stage")).toHaveAttribute("data-inspect", "true");
  await expect(hasIntro(page)).toHaveCount(0);

  // Scrolling back up turns inspect off and restacks
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator(".stage")).toHaveAttribute("data-inspect", "false");
  await expect(page.locator(".jewel[data-tilting]")).toHaveCount(0);
  await expect.poll(() => separation(page)).toBeLessThan(24);

  // Clicking topic 03 while stacked smooth-scrolls to spread, then selects topic 03
  await page.getByRole("button", { name: /Go to DISTINCT/i }).click();
  await expect(page.locator('.stage [data-slot="0"]')).toHaveAttribute(
    "href",
    "/curriculum/distinct"
  );
  await expect(hasIntro(page)).toHaveCount(0);

  // Scrolling back to top rebuilds animations on the newly mounted topic-03 CDs
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => separation(page)).toBeLessThan(24);
  await expect(page.locator('.stage [data-slot="0"]')).toHaveAttribute(
    "href",
    "/curriculum/distinct"
  );
});

test("reload mid-page preserves spread state and allows restacking on scroll up", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);
  const travel = await spacerHeight(page);

  await page.evaluate((y) => scrollTo(0, y), Math.ceil(travel) + 250);
  await expect(hasIntro(page)).toHaveCount(0);

  await page.reload();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(Math.floor(travel));
  await expect(hasIntro(page)).toHaveCount(0);
  expect(await separation(page)).toBeGreaterThan(100);

  await page.evaluate(() => scrollTo(0, 0));
  await expect(hasIntro(page)).toHaveCount(1);
  await expect.poll(() => separation(page)).toBeLessThan(24);
});

test("topic return sets spread scroll position before returnDisc runs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);
  const travel = await spacerHeight(page);

  await page.evaluate((y) => scrollTo(0, y), Math.ceil(travel));
  await expect(hasIntro(page)).toHaveCount(0);

  await page.getByRole("link", { name: "View problems" }).click();
  await expect(page.locator(".topic-disc")).toBeVisible();
  await page.getByRole("link", { name: "Back to gallery" }).click();

  await expect(page.locator(".stage")).toBeVisible();
  await expect(hasIntro(page)).toHaveCount(0);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThanOrEqual(Math.floor(travel));
  expect(await separation(page)).toBeGreaterThan(100);
});

test("reduced motion and deep links (/ #datasets, / #demo) open directly in final layout without jump", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(hasIntro(page)).toHaveCount(0);
  expect(await spacerHeight(page)).toBe(0);
  expect(await separation(page)).toBeGreaterThan(100);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#datasets");
  await expect(hasIntro(page)).toHaveCount(0);
  await expect(page.locator("#datasets h2")).toBeInViewport();

  await page.goto("/#demo");
  await expect(hasIntro(page)).toHaveCount(0);
  await expect(page.locator("#demo h1")).toBeInViewport();
});

test("works at 360px mobile width including #demo anchor link and reversible scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".stage[data-ready]")).toHaveCount(1);
  await expect(hasIntro(page)).toHaveCount(1);
  expect(await separation(page)).toBeLessThan(24);

  await page.getByRole("link", { name: /Interactive SQL demo/ }).click();
  await expect(hasIntro(page)).toHaveCount(0);
  await expect(page.locator("#demo h1")).toBeInViewport();
  expect(await separation(page)).toBeGreaterThan(80);

  await page.evaluate(() => scrollTo(0, 0));
  await expect(hasIntro(page)).toHaveCount(1);
  await expect.poll(() => separation(page)).toBeLessThan(24);
});
