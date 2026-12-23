import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

const databaseSuites = ["tests/*-database.test.ts", "tests/database-pool.test.ts"];

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/components/**/*.test.tsx", "tests/**/*.test.mjs", "tests/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...databaseSuites],
        },
      },
      {
        extends: true,
        test: {
          name: "database",
          include: databaseSuites,
          globalSetup: ["./tests/support/database-setup.ts"],
          // The suites share one database, and the backfill test counts every recipe in it.
          fileParallelism: false,
        },
      },
    ],
  },
});
