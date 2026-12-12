// @vitest-environment node
import { Client } from "pg";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { databaseConnection } from "@/lib/database-connection";

interface BackendPid {
  readonly pid: number;
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
  vi.stubEnv("VERCEL_URL", "cookbook.example.org");
  vi.stubEnv("VERCEL_REGION", "iad1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("separately loaded production routes reuse one Prisma client", async () => {
  const first = await import("@/lib/prisma");

  // A second route bundle can evaluate the module again in the same function.
  vi.resetModules();

  const second = await import("@/lib/prisma");

  expect(second.prisma === first.prisma, "reuse the same Prisma client across routes").toBe(true);
});

// Use the isolated CI database. Only the Vercel request context is supplied by the test.
test.skipIf(process.env.RUN_EMBEDDING_DB_TESTS !== "1")(
  "Vercel releases idle sessions and a warm function can still search unindexed recipes",
  { timeout: 15_000 },
  async () => {
    const background: Promise<unknown>[] = [];

    vi.stubGlobal(Symbol.for("@vercel/request-context"), {
      get: () => ({ waitUntil: (work: Promise<unknown>) => background.push(work) }),
    });

    const { env } = await import("@/lib/env");
    const { prisma } = await import("@/lib/prisma");
    const observer = new Client(databaseConnection(env.DATABASE_URL, env.DATABASE_SSL_CA));

    await observer.connect();

    try {
      const [session] = await prisma.$queryRaw<BackendPid[]>`SELECT pg_backend_pid() AS pid`;

      expect(background.length).toBeGreaterThan(0);
      await Promise.all(background);

      const connections = await observer.query("SELECT 1 FROM pg_stat_activity WHERE pid = $1", [
        session.pid,
      ]);

      expect(connections.rowCount).toBe(0);

      // Ending the whole pool would also release the session but break the next request.
      background.length = 0;

      const { hybridSearch } = await import("@/lib/search");
      const provider = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", provider);
      const result = await hybridSearch("toast", { cuisine: [crypto.randomUUID()] });
      expect(result._unsafeUnwrap()).toEqual({ results: [], total: 0 });
      expect(provider).not.toHaveBeenCalled();
      expect(background.length).toBeGreaterThan(0);
      await Promise.all(background);
    } finally {
      await observer.end();
    }
  },
);
