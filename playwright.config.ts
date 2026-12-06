import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;
const defaultChannel = isCI ? undefined : "msedge";
const port = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  expect: {
    timeout: 15000,
  },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : 2,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        channel: defaultChannel,
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "tablet",
      use: {
        ...devices["Desktop Chrome"],
        channel: defaultChannel,
        viewport: { width: 768, height: 1024 },
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 5"],
        channel: defaultChannel,
        viewport: { width: 375, height: 667 },
      },
    },
    {
      name: "reduced-motion",
      use: {
        ...devices["Desktop Chrome"],
        channel: defaultChannel,
        contextOptions: {
          reducedMotion: "reduce",
        },
      },
    },
  ],
  webServer: {
    command:
      process.env.PLAYWRIGHT_USE_PROD === "1"
        ? `npx next start -p ${port}`
        : `npx next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
