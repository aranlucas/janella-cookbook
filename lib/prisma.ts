import { PrismaClient } from "@prisma/client";
import { attachDatabasePool } from "@vercel/functions";
import type { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { databaseConnection } from "./database-connection";
import { isTransientDatabaseError, type ThrownValue, thrownValueSchema } from "./errors";
import { env } from "./env";
import { WakingPool } from "./waking-pool";

type PrismaGlobal = typeof globalThis & {
  prisma: PrismaClient | undefined;
  pool: Pool | undefined;
  prismaBeforeExitHookRegistered: boolean | undefined;
};

interface RetryOptions {
  readonly retryIf?: (error: ThrownValue) => boolean;
  readonly retries?: number;
  readonly baseDelayMs?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// SAFETY: this module owns the process-wide client, pool and shutdown hook.
const globalForPrisma = globalThis as PrismaGlobal;

function createPrismaClient() {
  const pool = new WakingPool({
    ...databaseConnection(env.DATABASE_URL, env.DATABASE_SSL_CA),
    max: env.DATABASE_POOL_MAX,
    idleTimeoutMillis: env.VERCEL_URL ? 5_000 : 30_000,
    // Railway cold start can take 5-10s, so give it a bit more headroom than the default
    connectionTimeoutMillis: 10_000,
  });

  // Let pg's idle timers run before Vercel suspends the function.
  if (env.VERCEL_URL) {
    attachDatabasePool(pool);
  }

  pool.on("error", () => {
    console.error("Unexpected pg pool error");
  });

  globalForPrisma.pool = pool;

  const adapter = new PrismaPg(pool);

  // Prisma's default error output can include query arguments. Keep the signal without the payload.
  const client = new PrismaClient({
    adapter,
    log:
      env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : [{ emit: "event", level: "error" }],
  });

  client.$on("error", () => {
    console.error("Prisma operation failed");
  });

  return client;
}

// Separate production route bundles can load this module in the same process.
globalForPrisma.prisma ??= createPrismaClient();

export const prisma = globalForPrisma.prisma;

// Graceful shutdown: drain the pool when the process exits
if (!globalForPrisma.prismaBeforeExitHookRegistered) {
  process.once("beforeExit", () => {
    globalForPrisma.pool?.end().catch(() => {
      console.error("Failed to close database pool");
    });
  });
  globalForPrisma.prismaBeforeExitHookRegistered = true;
}

/** Retry only idempotent reads. The caller handles the final error. */
export function withDatabaseRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 4; // ~0.4s, 0.8s, 1.6s, 3.2s = ~6s total, covers Railway wake-up
  const baseDelayMs = opts.baseDelayMs ?? 400;

  async function attempt(attemptNumber: number): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      const thrownValue = thrownValueSchema.parse(error);
      const isTransient = isTransientDatabaseError(thrownValue);
      const isLastAttempt = attemptNumber === retries;

      if (!isTransient || isLastAttempt || opts.retryIf?.(thrownValue) === false) {
        throw error;
      }

      const delay = baseDelayMs * 2 ** attemptNumber + Math.random() * 150;
      console.warn(
        `Transient DB error (attempt ${attemptNumber + 1}/${retries + 1}), retrying in ${Math.round(delay)}ms.`,
      );
      await sleep(delay);

      return attempt(attemptNumber + 1);
    }
  }

  return attempt(0);
}
