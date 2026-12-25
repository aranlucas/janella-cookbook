// Preloaded into `next start` by the verify skill (.agents/skills/verify). Playwright can only fake
// the browser's requests, and shared Auth's address is built in, so no flag or setting can answer
// the server's own key request or refuse everything else it sends.
//
// VERIFY_JWKS is the key set that prepare.ts wrote. VERIFY_LOG gets one JSON line per event: `armed`
// when this file loads, `keys`, and `outside` for a name lookup or a connection that would have left
// the machine, which is refused.
import dns from "node:dns";
import { appendFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { Socket } from "node:net";
import { z } from "zod";

const { VERIFY_LOG, VERIFY_JWKS } = z
  .object({ VERIFY_LOG: z.string().min(1), VERIFY_JWKS: z.string().min(1) })
  .parse(process.env);

const JWKS_URL = "https://auth.aranlucas.workers.dev/api/auth/jwks";

/** Socket.connect takes (options), (path), (port, host), or Node's own [normalized arguments]. */
const Destination = z.union([
  z.object({ path: z.string().min(1) }).transform(() => null),
  z
    .object({ host: z.string().default("localhost"), port: z.coerce.number() })
    .transform(({ host, port }) => ({ host, port })),
]);

const ConnectArguments = z.union([
  z.tuple([z.tuple([Destination], z.unknown())]).transform(([[destination]]) => destination),
  z.tuple([Destination], z.unknown()).transform(([destination]) => destination),
  z
    .tuple([z.coerce.number(), z.string()], z.unknown())
    .transform(([port, host]) => ({ host, port })),
  z.tuple([z.coerce.number()], z.unknown()).transform(([port]) => ({ host: "localhost", port })),
  z.tuple([z.string()], z.unknown()).transform(() => null),
]);

function record(event: string, to?: string) {
  appendFileSync(VERIFY_LOG, `${JSON.stringify({ event, pid: process.pid, to })}\n`);
}

const isLocal = (host: string) => /^(localhost|.+\.localhost|127(\.\d+){3}|::1)$/.test(host);

// Every client in the process ends up here: fetch, node:http, TLS and database drivers.
// oxlint-disable-next-line typescript/unbound-method -- The proxy passes on the socket as `this`.
Socket.prototype.connect = new Proxy(Socket.prototype.connect, {
  apply(connect, socket: Socket, args: Parameters<Socket["connect"]>) {
    const destination = ConnectArguments.parse(args);

    if (destination === null || isLocal(destination.host)) {
      return connect.apply(socket, args);
    }

    const to = `${destination.host}:${destination.port}`;
    record("outside", to);
    process.nextTick(() => socket.destroy(new Error(`verify refused a connection to ${to}`)));

    return socket;
  },
});

const { lookup } = dns;
const { lookup: lookupPromise } = dns.promises;

function refuseLookup(host: string) {
  record("outside", host);

  return Object.assign(new Error(`verify refused to look up ${host}`), { code: "ENOTFOUND" });
}

// Website imports look a name up themselves, before they connect.
dns.lookup = new Proxy(lookup, {
  apply(target, self, args: Parameters<typeof lookup>) {
    const [host] = args;
    const callback = args.at(-1);

    if (isLocal(host)) {
      target.apply(self, args);

      return;
    }

    const error = refuseLookup(host);
    process.nextTick(() => {
      // oxlint-disable-next-line anti-slop/no-runtime-typeof -- Only Node's own overloads reach this.
      if (typeof callback === "function") {
        callback(error, "", 0);
      }
    });
  },
});

dns.promises.lookup = new Proxy(lookupPromise, {
  apply(target, self, args: Parameters<typeof lookupPromise>) {
    return isLocal(args[0]) ? target.apply(self, args) : Promise.reject(refuseLookup(args[0]));
  },
});

syncBuiltinESMExports();

const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const { url } = new Request(input, init);

  if (url !== JWKS_URL) {
    return realFetch(input, init);
  }

  record("keys");

  return new Response(await readFile(VERIFY_JWKS), {
    headers: { "content-type": "application/json" },
  });
};

record("armed");
