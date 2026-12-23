// @vitest-environment node
import { expect, inject, test } from "vitest";
import { prismaCli } from "./support/postgres";

// Production only gets what the migrations contain. A schema.prisma change without a migration
// works locally with `db:push` and then fails in production.
test("the migrations build the schema that schema.prisma describes", async () => {
  const databaseUrl = inject("databaseUrl");

  if (!databaseUrl) {
    throw new Error("The database setup did not provide a database.");
  }

  const { stdout } = await prismaCli(databaseUrl, [
    "migrate",
    "diff",
    "--from-config-datasource",
    "--to-schema=prisma/schema.prisma",
    "--script",
  ]);

  expect(stdout.trim()).toBe("-- This is an empty migration.");
});
