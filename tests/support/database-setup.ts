import type { TestProject } from "vitest/node";
import { startPostgres } from "./postgres";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl?: string;
  }
}

export default async function setup(project: TestProject) {
  const database = await startPostgres();
  project.provide("databaseUrl", database.url);

  return database.stop;
}
