import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PUBLIC_ROUTES = [
  "/",
  "/curriculum",
  "/curriculum/select-basics",
  "/practice/select-all-departments",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/playground",
  "/privacy",
  "/terms",
  "/does-not-exist-404",
];

test.describe("UI, Theme, Accessibility, Lenis & Editor Audit", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`Public route ${route} passes accessibility checks in both themes`, async ({
      page,
    }, testInfo) => {
      if (testInfo.project.name !== "desktop" && testInfo.project.name !== "mobile") {
        return;
      }

      test.setTimeout(60000);

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const externalCdnHits: string[] = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") {
          const text = msg.text();
          // Browser logs a 404 resource error when testing the intentional 404 route
          if (
            page.url().endsWith("/does-not-exist-404") &&
            text.includes("status of 404")
          ) {
            return;
          }
          consoleErrors.push(`${page.url()}: ${text}`);
        }
      });
      page.on("pageerror", (err) => {
        pageErrors.push(`${page.url()}: ${err.message}`);
      });
      page.on("request", (req) => {
        const url = req.url();
        if (url.includes("cdn.jsdelivr.net") || url.includes("unpkg.com")) {
          externalCdnHits.push(url);
        }
      });

      for (const theme of ["dark", "light"] as const) {
        await page.context().addCookies([
          { name: "quro_theme", value: theme, url: "http://localhost:3100" },
        ]);

        const res = await page.goto(route, { waitUntil: "load" });
        if (route === "/does-not-exist-404") {
          expect(res?.status()).toBe(404);
        } else {
          expect(res?.status()).toBe(200);
        }

        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

        if (route === "/practice/select-all-departments") {
          // Ensure bundled Monaco mounts cleanly without CDN requests
          await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20000 });
        }

        // Verify SkipToContent link & main landmark exist on every route
        await expect(page.locator('a[href="#main-content"]')).toHaveCount(1);
        await expect(page.locator("#main-content")).toHaveCount(1);

        // Verify Lenis active ONLY on landing page after client hydration
        if (route === "/") {
          if (testInfo.project.name === "desktop") {
            await expect
              .poll(() =>
                page.evaluate(() => document.documentElement.classList.contains("lenis"))
              )
              .toBe(true);
          }
        } else {
          const hasLenis = await page.evaluate(() =>
            document.documentElement.classList.contains("lenis")
          );
          expect(hasLenis).toBe(false);
        }

        // Verify no horizontal overflow
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(
          overflow.scrollWidth,
          `${route} (${theme}, ${testInfo.project.name}) overflow`
        ).toBeLessThanOrEqual(overflow.innerWidth + 1);

        // Ensure scroll-reveal elements are visible at full opacity via stylesheet without mutating React DOM attributes
        await page.addStyleTag({
          content:
            "html.js .reveal-init { opacity: 1 !important; transform: none !important; transition: none !important; }",
        });

        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa"])
          .analyze();

        expect(
          axe.violations,
          `Axe violations on ${route} (${theme}, ${testInfo.project.name}): ${JSON.stringify(
            axe.violations.map((v) => ({ id: v.id, nodes: v.nodes.length })),
            null,
            2
          )}`
        ).toEqual([]);
      }

      expect(externalCdnHits).toEqual([]);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }

  test("Authenticated /dashboard passes axe contrast & zero console errors in both themes", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop" && testInfo.project.name !== "mobile") {
      return;
    }

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const origin = new URL(page.url()).origin;
    const unique = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const res = await page.request.post("/api/auth/register", {
      headers: {
        Origin: origin,
      },
      data: {
        email: `a11y_${unique}@example.com`,
        password: "Password123",
        displayName: "A11y Tester",
        username: `a11y_${unique}`.slice(0, 24),
      },
    });
    expect(res.ok()).toBe(true);

    for (const theme of ["dark", "light"] as const) {
      await page.context().addCookies([
        { name: "quro_theme", value: theme, url: "http://localhost:3100" },
      ]);
      await page.goto("/dashboard", { waitUntil: "load" });
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

      await expect(page.locator("#main-content")).toBeVisible();
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      expect(axe.violations).toEqual([]);
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Keyboard navigation: skip link, Escape on Schema Preview & Guest Submit modals", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop") return;
    test.setTimeout(60000);

    await page.goto("/curriculum");
    await page.keyboard.press("Tab");
    const focusedHref = await page.evaluate(() =>
      document.activeElement?.getAttribute("href")
    );
    expect(focusedHref).toBe("#main-content");

    await page.goto("/practice/select-all-departments");
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20000 });

    // Open Schema Preview modal and close via Escape
    const previewBtn = page.locator('button:has-text("Preview")').first();
    await previewBtn.click();
    const previewDialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(previewDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(previewDialog).toBeHidden();

    // Open Guest Submit modal via Submit button and close via Escape
    await page.getByTestId("submit-query-btn").click();
    await expect(previewDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(previewDialog).toBeHidden();
  });

  test("Plain-mode fallback editor works and Lenis tears down when leaving /", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name !== "desktop") return;
    test.setTimeout(60000);

    // Start on landing page -> Lenis active
    await page.goto("/", { waitUntil: "load" });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.classList.contains("lenis")))
      .toBe(true);

    // Client-side navigation via link to /curriculum -> Lenis removed
    await page.locator('header a[href="/curriculum"]').first().click();
    await expect(page).toHaveURL(/\/curriculum$/);
    await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.classList.contains("lenis"))
    ).toBe(false);

    // Practice editor: toggle to Plain Mode fallback textarea and run query
    await page.goto("/practice/select-all-departments");
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 15000 });

    await page.locator('button:has-text("Plain Mode")').click();
    const textarea = page.getByTestId("sql-fallback-textarea");
    await expect(textarea).toBeVisible();
    await textarea.fill("SELECT * FROM departments ORDER BY department_id;");

    await page.getByTestId("run-query-btn").click();
    await expect(page.getByText("Sample Query Executed Successfully")).toBeVisible({
      timeout: 10000,
    });
  });

  test("Reduced motion disables Lenis, nav-link underline transitions, and Tailwind animations", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name !== "reduced-motion") return;

    await page.goto("/");
    const checks = await page.evaluate(() => {
      const lenisActive = document.documentElement.classList.contains("lenis");
      const navLink = document.querySelector(".nav-link");
      const navAfterDuration = navLink
        ? getComputedStyle(navLink, "::after").transitionDuration
        : null;
      const pulseEl = document.createElement("div");
      pulseEl.className = "animate-pulse";
      document.body.appendChild(pulseEl);
      const pulseAnim = getComputedStyle(pulseEl).animationName;
      pulseEl.remove();

      return { lenisActive, navAfterDuration, pulseAnim };
    });

    expect(checks.lenisActive).toBe(false);
    expect(checks.navAfterDuration).toBe("0s");
    expect(checks.pulseAnim).toBe("none");
  });
});
