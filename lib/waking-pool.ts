import { callbackify } from "node:util";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";

type ConnectCallback = (
  error: Error | undefined,
  client: PoolClient | undefined,
  release: (error?: Error | boolean) => void,
) => void;

// PostgreSQL's cannot_connect_now: the server answers but is still starting up.
const startingUpSchema = z.object({ code: z.literal("57P03") });

const RETRY_DELAYS_MS = [200, 400, 800, 1_600, 3_200];

/**
 * Railway puts the idle database to sleep, and PostgreSQL refuses the connection that wakes it.
 * Waiting here is safe for writes too, because a refused connection has not run any SQL.
 */
export class WakingPool extends Pool {
  override connect(): Promise<PoolClient>;
  override connect(callback: ConnectCallback): void;
  override connect(callback?: ConnectCallback): Promise<PoolClient> | void {
    if (!callback) {
      return this.#connectWhenAwake();
    }

    callbackify(() => this.#connectWhenAwake())((error, client) => {
      callback(error ?? undefined, client, (releaseError) => {
        client?.release(releaseError);
      });
    });
  }

  async #connectWhenAwake(attempt = 0): Promise<PoolClient> {
    try {
      return await super.connect();
    } catch (error) {
      const delay = RETRY_DELAYS_MS[attempt];

      if (delay === undefined || !startingUpSchema.safeParse(error).success) {
        throw error;
      }

      await new Promise((resolve) => {
        setTimeout(resolve, delay);
      });

      return this.#connectWhenAwake(attempt + 1);
    }
  }
}
