import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

const firstSlug = "iv-tuition-credit-runner-up";
const firstHref = "/practice/" + firstSlug;

test("shows Interview and Notes in desktop or mobile navigation while Playground stays available by URL", async ({ page }) => {
  await page.goto("/");
  const mobile = page.getByRole("button", { name: "Open mobile navigation menu" });
  const isMobile = await mobile.isVisible();
  if (isMobile) await mobile.click();
  const navigation = page.getByRole("navigation", { name: isMobile ? "Mobile Links" : "Main Navigation" });
  await expect(navigation.getByRole("link")).toHaveText(["Curriculum", "Interview", "Notes", "Datasets"]);
  await expect(page.locator('a[href="/playground"]')).toHaveCount(0);
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Interview" })).toBeAttached();

  expect((await page.goto("/playground"))?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("searches notes and follows Now solve to the practice IDE", async ({ page }) => {
  await page.goto("/notes/interview");
  const search = page.getByRole("searchbox", { name: "Search notes" });
  await search.fill("no matching pattern");
  await expect(page.getByText("No notes match this search.")).toBeVisible();
  await search.fill("dense rank");
  const note = page.getByRole("link", { name: /Nth highest value and ties/ });
  await expect(note).toBeVisible();
  await note.click();
  await expect(page.getByRole("heading", { name: "Worked example" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Sample output (up to five rows)" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Adjacent notes" }).getByRole("link").first()).toBeVisible();
  await page.getByRole("link", { name: "Q1 Runner-up credit load Warm-up" }).click();
  await expect(page).toHaveURL(firstHref);
  await expect(page.getByTestId("practice-problem-number")).toHaveText("Q1");
  await expect(page.getByText("Interview · Warm-up")).toBeVisible();
  if (await page.getByRole("button", { name: "Problem & Hints" }).isVisible()) {
    await page.getByRole("button", { name: "Problem & Hints" }).click();
  }
  await expect(page.getByRole("link", { name: "Read the pattern note" })).toHaveAttribute("href", "/notes/iv-nth-highest");
  await expect(page.getByRole("link", { name: "Back to interview questions" })).toHaveAttribute("href", "/interview");
});

test("level tabs work by keyboard and the pattern filter narrows results", async ({ page }) => {
  await page.goto("/interview");
  const warmUp = page.getByRole("tab", { name: "Warm-up" });
  await expect(warmUp).toHaveAttribute("aria-selected", "true");
  await warmUp.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Core" })).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Core" }).getByRole("link")).toHaveCount(12);
  await page.getByLabel("Pattern").selectOption("iv-median");
  const matches = page.getByRole("tabpanel", { name: "Core" }).getByRole("link");
  await expect(matches).toHaveCount(1);
  await expect(matches.first()).toContainText("Per-status median finance amount");
});

test("fits administrator navigation at 1024 pixels", async ({ page }, testInfo) => {
  if (testInfo.project.name !== "desktop") return;
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.route("**/api/auth/me", (route) => route.fulfill({
    json: { data: { user: { displayName: "A Very Long Administrator Display Name", role: "admin" }, googleSignIn: false } },
  }));
  await page.goto("/interview");
  const navigation = page.getByRole("navigation", { name: "Main Navigation" });
  await expect(navigation.getByRole("link")).toHaveText(["Curriculum", "Interview", "Notes", "Datasets", "Dashboard", "Admin"]);
  const admin = await navigation.getByRole("link", { name: "Admin", exact: true }).boundingBox();
  const theme = await page.getByRole("group", { name: "Theme mode" }).boundingBox();
  const logout = await page.getByTestId("nav-logout-btn").boundingBox();
  expect(admin!.x + admin!.width).toBeLessThanOrEqual(theme!.x);
  expect(logout!.x + logout!.width).toBeLessThanOrEqual(1024);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);
});

test("submits an interview query, updates progress and restores unlocked content through gated endpoints", async ({ page }, testInfo) => {
  if (!["desktop", "mobile"].includes(testInfo.project.name)) return;
  test.setTimeout(60000);
  await page.goto("/login");
  const unique = randomUUID().replace(/-/g, "").slice(0, 16);
  const register = await page.request.post("/api/auth/register", {
    headers: { Origin: new URL(page.url()).origin },
    data: {
      email: "interview_" + unique + "@example.com",
      password: "Interview-" + randomUUID(),
      displayName: "Interview Test",
      username: "iv_" + unique,
    },
  });
  expect(register.ok()).toBe(true);

  await page.goto(firstHref);
  const editorTab = page.getByRole("button", { name: "Editor & Results" });
  if (await editorTab.isVisible()) await editorTab.click();
  const plainMode = page.getByRole("button", { name: /Plain Mode/i });
  if (await plainMode.isVisible()) await plainMode.click();
  await page.getByTestId("sql-fallback-textarea").fill("SELECT MAX(credits) AS second_credits FROM courses WHERE credits < (SELECT MAX(credits) FROM courses);");
  await page.getByTestId("run-query-btn").click();
  await expect(page.getByText("Sample Query Executed Successfully")).toBeVisible();
  await page.getByTestId("submit-query-btn").click();
  await expect(page.getByText("Accepted (All 3 Tests Passed)")).toBeVisible();
  const problemTab = page.getByRole("button", { name: "Problem & Hints" });
  if (await problemTab.isVisible()) await problemTab.click();
  await expect(page.getByTestId("next-problem-btn")).toHaveAttribute("href", "/practice/iv-latest-cart-per-shopper");
  await page.getByRole("link", { name: "Back to interview questions" }).click();
  await expect(page.getByText("1 of 12 solved")).toBeVisible();
  await expect(page.locator('main a[href="' + firstHref + '"]')).toContainText("Solved");

  if (testInfo.project.name === "mobile") return;

  const otherSlug = "iv-latest-cart-per-shopper";
  const otherPath = "/practice/" + otherSlug;
  await page.goto(otherPath);
  await page.getByRole("button", { name: /Unlock/ }).first().click();
  await page.getByRole("button", { name: /Unlock/ }).first().click();
  await page.getByRole("button", { name: "Reveal Reference Solution" }).click();
  await page.getByRole("button", { name: "I Understand, Reveal Solution" }).click();
  await expect(page.getByText("Reference SQL:")).toBeVisible();

  const responses = Promise.all(["hints/1", "hints/2", "solution"].map((suffix) =>
    page.waitForResponse((response) => response.request().method() === "GET" &&
      response.url().endsWith("/api/questions/" + otherSlug + "/" + suffix) && response.ok())
  ));
  const document = await page.reload();
  const html = await document!.text();
  expect(html).not.toContain("Each customer gets a separate comparison.");
  expect(html).not.toContain("ROW_NUMBER() OVER (PARTITION BY customer_id");
  await responses;
  await expect(page.getByText("Each customer gets a separate comparison.")).toBeVisible();
  await expect(page.getByText("Assign an ordered position within each customer.")).toBeVisible();
  await expect(page.getByText(/Number orders separately for each customer/)).toBeVisible();
});
