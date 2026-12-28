import { test, expect } from "@playwright/test";

test("browse, inspect and open a practice topic", async ({ page }) => {
  await page.goto("/");
  const gallery = page.getByRole("region", { name: "SQL practice collection" });
  const link = gallery.getByRole("link", { name: "View problems" });
  await gallery.getByRole("button", { name: "Previous topic" }).click();
  await expect(link).toHaveAttribute("href", "/curriculum/query-optimization");
  await gallery.getByRole("button", { name: "Next topic" }).click();
  await expect(link).toHaveAttribute("href", "/curriculum/select-basics");
  await gallery.getByRole("button", { name: "Inspect cover" }).click();
  await expect(gallery.getByRole("button", { name: "Show collection" })).toBeVisible();
  await page.keyboard.press("Escape");
  await gallery.getByRole("button", { name: "Inspect cover" }).click();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(link).toHaveAttribute("href", "/curriculum/select-basics");
  await page.keyboard.press("ArrowRight");
  await page.getByRole("link", { name: "Skip to main content" }).focus();
  await page.keyboard.press("Escape");
  await expect(gallery.getByRole("button", { name: "Inspect cover" })).toBeVisible();
  await expect(link).toHaveAttribute("href", "/curriculum/where-filtering");
  await expect(gallery.locator('.jewel[data-slot="0"] .disc-label strong')).toHaveText(
    "WHERE & Logical Operators"
  );
  await gallery.locator('.jewel[data-slot="0"]').click();
  await expect(page).toHaveURL(/curriculum\/where-filtering$/);
  await expect(page.locator(".topic-disc strong")).toHaveText("WHERE & Logical Operators");
  await expect(page.locator("h1")).toContainText("WHERE");
  await expect(page.locator('a[href^="/practice/"]')).toHaveCount(40);
});

test("the cover opens and releases its disc before the problems appear", async ({ page }) => {
  await page.goto("/");
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  await page.evaluate(() => {
    const flags = document.documentElement.dataset;
    const observer = new MutationObserver(() => {
      const scene = document.querySelector(".disc-flight");
      if (!scene) return;
      if (scene.querySelector(".lid")?.getAnimations().length) flags.hinge = "true";
      if (scene.querySelector(":scope > .record")?.getAnimations().length) flags.released = "true";
      if (scene.hasAttribute("data-landing")) flags.landing = "true";
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-landing"],
    });
  });
  await page.locator('.jewel[data-slot="0"]').click();
  await expect(page).toHaveURL(/curriculum\/select-basics$/);
  await expect(page.locator(".disc-flight")).toHaveCount(0);
  const flags = await page.evaluate(() => {
    const { hinge, released, landing } = document.documentElement.dataset;
    return [!!hinge, !!released, !!landing];
  });
  expect(flags).toEqual([!reduced, !reduced, !reduced]);
  await expect(page.locator(".topic-disc")).toBeVisible();
  await expect(page.locator(".problem-tracks a").first()).toHaveCSS("opacity", "1");
});

test("browser Back puts the CD back in its original slot and closes the lid", async ({ page }) => {
  await page.goto("/");
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  await page.getByRole("button", { name: "Next topic" }).click();
  const selected = page.locator('.stage [data-slot="0"]');
  await expect(selected).toHaveAttribute("href", "/curriculum/where-filtering");
  await selected.click();
  await expect(page.locator(".topic-disc")).toBeVisible();
  await page.evaluate(() => {
    const flags = document.documentElement.dataset;
    const observer = new MutationObserver(() => {
      const scene = document.querySelector(".disc-flight[data-reverse]");
      if (!scene) return;
      const title = scene.querySelector(":scope > .record strong")?.textContent;
      if (title) flags.returnedDisc = title;
      if (scene.querySelector(".tray .record")) flags.returnedDiscSeated = "true";
      if (scene.querySelector(".lid")?.getAnimations().length) flags.returnedLidClosing = "true";
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  if (!reduced) {
    await expect(page.locator("html")).toHaveAttribute("data-returned-disc", "WHERE & Logical Operators");
    await expect(page.locator("html")).toHaveAttribute("data-returned-disc-seated", "true");
    await expect(page.locator("html")).toHaveAttribute("data-returned-lid-closing", "true");
  }
  await expect(page.locator(".disc-flight")).toHaveCount(0);
  await expect(selected).toBeVisible();
  await expect(selected).toHaveAttribute("href", "/curriculum/where-filtering");
  await expect(page.locator(".scale [aria-current]")).toHaveText("02");
});

test("Back to gallery restores Inspect and Escape skips only the return animation", async ({
  page,
}) => {
  await page.goto("/");
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  await page.getByRole("button", { name: "Inspect cover" }).click();
  await expect(page.getByRole("button", { name: "Show collection" })).toBeVisible();
  await page.getByRole("link", { name: "View problems" }).click();
  await expect(page.locator(".topic-disc")).toBeVisible();
  await page.getByRole("link", { name: "Back to gallery" }).click();
  if (!reduced) {
    await expect(page.locator(".disc-flight[data-reverse]")).toBeAttached();
    await page.keyboard.press("Escape");
  }
  await expect(page.locator(".disc-flight")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show collection" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Inspect cover" })).toBeVisible();
});
