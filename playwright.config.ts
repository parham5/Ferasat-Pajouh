import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3187";
if (!/^postgresql:\/\/[^/]+@127\.0\.0\.1:\d+\/fp_check_[a-z0-9]+\?schema=public$/.test(process.env.DATABASE_URL??"") || baseURL!=="http://localhost:3187") throw new Error("Use npm run test:e2e for an isolated local database.");

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 2,
  reporter: "list",
  use: {
    baseURL,
    channel: "chrome",
    headless: true,
    viewport: { width: 1280, height: 800 },
    actionTimeout: 10000,
    navigationTimeout: 30000,
    screenshot: "only-on-failure",
    video: "off",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: process.env.E2E_SERVER_COMMAND ?? "npm run dev",
    url: baseURL,
    timeout: 120000,
    reuseExistingServer: false,
  },
});
