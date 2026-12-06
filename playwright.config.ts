import { defineConfig, devices } from "@playwright/test";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const IS_CDP = Boolean(process.env.MOLI_CDP_URL ?? process.env.PLAYWRIGHT_CDP_URL);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: !IS_CDP,
  workers: IS_CDP ? 1 : undefined,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-360",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 360, height: 780 },
      },
    },
  ],
  webServer: {
    // In CI the build step runs before this job step, so `next start` is correct.
    // Locally, `next dev` is preferred for fast iteration.
    command: process.env.CI ? "npm start -- --port 3000" : "npm run dev -- --port 3000",
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
