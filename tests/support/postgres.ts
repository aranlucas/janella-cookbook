import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PostgreSqlContainer } from "@testcontainers/postgresql";

const run = promisify(execFile);

/** Run the Prisma CLI against one database. An explicit URL wins over the caller's .env file. */
export function prismaCli(databaseUrl: string, args: readonly string[]) {
  return run("node_modules/.bin/prisma", [...args], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
}

/**
 * Start a throwaway database on a free port and apply the migrations production uses.
 * It needs Docker. Testcontainers removes the container even if the test run is killed.
 */
export async function startPostgres() {
  const container = await new PostgreSqlContainer("pgvector/pgvector:0.8.7-pg18").start();
  const url = container.getConnectionUri();

  try {
    await prismaCli(url, ["migrate", "deploy"]);
  } catch (error) {
    await container.stop();
    throw error;
  }

  return { url, stop: () => container.stop() };
}
