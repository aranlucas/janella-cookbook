import { defineConfig } from "@playwright/test";
import config from "./playwright.config";
import { deploymentURL } from "./e2e/support/deployment-auth";

export default defineConfig(config, {
  // Live deployments can share a real database. Writes and provider calls stay
  // covered by the isolated suite, while these checks exercise the deployed UI.
  grepInvert: /@isolated/,
  globalSetup: "./e2e/support/deployment-setup.ts",
  projects: [
    {
      name: "chromium",
      webServer: undefined,
      // The base Chromium project overrides top-level testIgnore. Keep its
      // outage exclusion and exclude imports that use the isolated member.
      testIgnore: [
        "**/database-outage.spec.ts",
        "**/live-imports.spec.ts",
        "**/import-parsing.spec.ts",
      ],
    },
  ],
  // Parallel browser checks can exhaust the shared preview database connection limit.
  workers: 1,
  reporter: [["line"], ["html", { outputFolder: "playwright-deployment-report", open: "never" }]],
  use: {
    baseURL: deploymentURL(process.env.PLAYWRIGHT_BASE_URL),
    storageState: "playwright/.cache/deployment.json",
    // Traces capture authentication cookies and must not be uploaded from CI.
    trace: "off",
  },
});
