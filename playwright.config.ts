import { defineConfig, devices } from "@playwright/test";
import { AUTH_SECRET } from "./e2e/support/member";

const baseURL = `http://localhost:${process.env.PORT ?? 3000}`;

const isolatedApp = {
  NODE_ENV: "production",
  // Empty values also stop Next.js from reading these from the caller's .env files.
  DATABASE_SSL_CA: "",
  BETTER_AUTH_URL: baseURL,
  BETTER_AUTH_SECRET: AUTH_SECRET,
  BETTER_AUTH_CLIENT_ID: "",
  BETTER_AUTH_CLIENT_SECRET: "",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 4 : undefined,
  // Never open the report by itself: that would keep a failed local run from exiting.
  reporter: process.env.CI ? "github" : [["list"], ["html", { open: "never" }]],
  timeout: process.env.CI ? 60_000 : 30_000,
  globalSetup: "./e2e/support/member-setup.ts",

  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: process.env.CI ? 45_000 : 15_000,
  },

  projects: [
    {
      // Breaks the shared database for a moment, so it runs after every other test.
      name: "database-outage",
      testMatch: "database-outage.spec.ts",
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      testIgnore: "database-outage.spec.ts",
      use: { ...devices["Desktop Chrome"] },
      // A project server starts after globalSetup, so this commit is built and served against the
      // throwaway database started there. A top-level webServer would start before it.
      webServer: {
        // Keep Next in Playwright's process group so teardown stops the server.
        command:
          "node node_modules/next/dist/bin/next build && node node_modules/next/dist/bin/next start",
        // Recipe saves schedule embeddings even without credentials. Keep fixture text local.
        env:
          process.env.LIVE_IMPORT_TESTS === "1"
            ? isolatedApp
            : {
                ...isolatedApp,
                ZEROROUTER_BASE_URL: "http://127.0.0.1:1/v1",
                ZEROROUTER_API_KEY: "",
              },
        url: baseURL,
        // Another server on this port could be using a real database.
        reuseExistingServer: false,
        stdout: "pipe",
        timeout: 300_000,
      },
    },
  ],
});
