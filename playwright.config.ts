import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;

const isolatedAuth = {
  BETTER_AUTH_URL: baseURL,
  BETTER_AUTH_CLIENT_ID: "",
  BETTER_AUTH_CLIENT_SECRET: "",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? "github" : "html",
  timeout: process.env.CI ? 60_000 : 30_000,
  globalSetup: "./e2e/support/member-setup.ts",

  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: process.env.CI ? 45_000 : 15_000,
  },

  // CI tests the app built from this commit against its isolated database.
  // An explicit URL remains available for deployment-specific test runs.
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // Keep Next in Playwright's process group so teardown stops the server.
        command: "node node_modules/next/dist/bin/next start",
        // Recipe saves schedule embeddings even without credentials. Keep fixture text local.
        env:
          process.env.LIVE_IMPORT_TESTS === "1"
            ? isolatedAuth
            : { ...isolatedAuth, FREELLM_BASE_URL: "http://127.0.0.1:1/v1", FREELLM_API_KEY: "" },
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
