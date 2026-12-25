// @vitest-environment node
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";

const run = promisify(execFile);

const Event = z.looseObject({ event: z.string() });

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "outside-"));
});

afterEach(() => rm(folder, { recursive: true }));

/** Run a module the way the skill runs Next.js: with the file preloaded, in a process of its own. */
async function runGuarded(code: string) {
  const { stdout } = await run(process.execPath, ["--input-type=module", "--eval", code], {
    env: {
      NODE_ENV: "test",
      PATH: process.env.PATH,
      NODE_OPTIONS: `--import=${pathToFileURL("e2e/verify/outside.ts").href}`,
      VERIFY_LOG: join(folder, "log"),
      VERIFY_JWKS: join(folder, "jwks.json"),
    },
  });

  const log = await readFile(join(folder, "log"), "utf8");

  const events = log
    .trim()
    .split("\n")
    .map((line) => Event.parse(JSON.parse(line)));

  return { stdout, events: events.filter(({ event }) => event !== "armed") };
}

// 192.0.2.1 and .invalid are reserved for examples, so a broken guard reaches nobody.
test.each([
  ["fetch", "api.invalid:443", `await fetch("https://api.invalid/v1").catch(refused)`],
  ["a fetch by address", "192.0.2.1:80", `await fetch("http://192.0.2.1/").catch(refused)`],
  [
    "node:https",
    "api.invalid:443",
    `import { get } from "node:https"; get("https://api.invalid/v1").on("error", refused)`,
  ],
  [
    "a plain socket",
    "api.invalid:443",
    `import { connect } from "node:net"; connect(443, "api.invalid").on("error", refused)`,
  ],
  [
    "a name lookup",
    "api.invalid",
    `import { lookup } from "node:dns/promises"; await lookup("api.invalid", { all: true }).catch(refused)`,
  ],
  [
    "a name lookup with a callback",
    "api.invalid",
    `import { lookup } from "node:dns"; lookup("api.invalid", refused)`,
  ],
])("%s to another machine is refused and logged", async (_client, to, code) => {
  const { stdout, events } = await runGuarded(
    `const refused = (error) => console.log(error ? "refused" : "sent"); ${code}`,
  );

  expect(stdout).toBe("refused\n");
  expect(events.map((event) => [event.event, event.to])).toEqual([["outside", to]]);
});

test("a request to this machine goes through and is not logged", async () => {
  const server = createServer((_request, response) => response.end("local"));
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const { port } = z.object({ port: z.number() }).parse(server.address());

  try {
    const { stdout, events } = await runGuarded(
      `console.log(await (await fetch("http://127.0.0.1:${port}/")).text())`,
    );

    expect(stdout).toBe("local\n");
    expect(events).toEqual([]);
  } finally {
    server.close();
  }
});

test("shared Auth's key set is answered from the run, and only at its own address", async () => {
  await writeFile(join(folder, "jwks.json"), "fixture keys");

  const { stdout, events } = await runGuarded(`
    console.log(await (await fetch("https://auth.aranlucas.workers.dev/api/auth/jwks")).text());
    await fetch("https://auth.invalid/api/auth/jwks").catch(() => console.log("refused"));
  `);

  expect(stdout).toBe("fixture keys\nrefused\n");
  expect(events.map(({ event }) => event)).toEqual(["keys", "outside"]);
});
