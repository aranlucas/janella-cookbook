// @vitest-environment node

import { once } from "node:events";
import { createServer } from "node:net";
import { afterEach, expect, test } from "vitest";
import { z } from "zod";
import { WakingPool } from "@/lib/waking-pool";

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

/** One PostgreSQL wire message: a type byte, then a length that includes itself. */
function message(type: string, body: Buffer) {
  const length = Buffer.alloc(4);
  length.writeInt32BE(body.length + 4);

  return Buffer.concat([Buffer.from(type), length, body]);
}

const AUTHENTICATED = message("R", Buffer.alloc(4));
const EMPTY_RESULT = message("I", Buffer.alloc(0));
const READY = message("Z", Buffer.from("I"));

/** A server that refuses its first connections with the given SQLSTATE, then accepts. */
async function startServer(refusals: number, code: string) {
  let connections = 0;

  const server = createServer((socket) => {
    connections += 1;
    const refuse = connections <= refusals;

    socket.on("error", () => socket.destroy());
    socket.once("data", () => {
      if (refuse) {
        socket.end(message("E", Buffer.from(`SFATAL\0C${code}\0Mrefused\0\0`)));
      } else {
        socket.write(Buffer.concat([AUTHENTICATED, READY]));
        socket.on("data", (data) => {
          if (data.toString("latin1", 0, 1) === "Q") {
            socket.write(Buffer.concat([EMPTY_RESULT, READY]));
          }
        });
      }
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const { port } = z.object({ port: z.number() }).parse(server.address());

  const pool = new WakingPool({
    host: "127.0.0.1",
    port,
    user: "cook",
    password: "unused",
    database: "cookbook",
  });

  cleanups.push(async () => {
    await pool.end();
    server.close();
  });

  return { pool, connections: () => connections };
}

test("a connection refused while the database wakes is retried until it is ready", async () => {
  const { pool, connections } = await startServer(2, "57P03");

  const client = await pool.connect();
  client.release();

  expect(connections()).toBe(3);
});

test("a query waits for the database to wake", async () => {
  const { pool, connections } = await startServer(1, "57P03");

  await pool.query("");

  expect(connections()).toBe(2);
});

test("a rejected login fails at once instead of being retried", async () => {
  const { pool, connections } = await startServer(1, "28P01");

  await expect(pool.connect()).rejects.toMatchObject({ code: "28P01" });
  expect(connections()).toBe(1);
});
