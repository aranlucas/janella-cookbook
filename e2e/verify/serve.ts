// Playwright stops its server and database when a test ends, so it cannot hold the app open for
// browsing and MCP calls. This starts the same fixtures with `next dev` until it is stopped.
// Usage: PORT=3210 node --import jiti/register e2e/verify/serve.ts <token-file>
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { issuer } from "../../lib/upstream-auth";
import { startPostgres } from "../../tests/support/postgres";
import { AUTH_SECRET } from "../support/member";
import { createFixtures } from "../support/member-setup";

const port = process.env.PORT ?? "3210";
const origin = `http://localhost:${port}`;
const database = await startPostgres();

try {
  await createFixtures(database.url, origin);

  const { publicKey, privateKey } = await generateKeyPair("RS256");

  const token = await new SignJWT({ client_id: "verify", scope: "cookbook:access" })
    .setProtectedHeader({ alg: "RS256", typ: "at+jwt" })
    .setIssuer(issuer)
    .setAudience(`${origin}/api/mcp`)
    .setSubject("verify-cook")
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(privateKey);

  await writeFile(process.argv[2], token);

  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", port], {
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_OPTIONS: `--import=${pathToFileURL("e2e/verify/shared-auth.ts").href}`,
      VERIFY_JWKS: JSON.stringify({ keys: [{ ...(await exportJWK(publicKey)), alg: "RS256" }] }),
      // Set every provider variable, so a developer's .env files cannot supply a real one.
      DATABASE_URL: database.url,
      DATABASE_SSL_CA: "",
      BETTER_AUTH_URL: origin,
      BETTER_AUTH_SECRET: AUTH_SECRET,
      BETTER_AUTH_CLIENT_ID: "",
      BETTER_AUTH_CLIENT_SECRET: "",
      ZEROROUTER_BASE_URL: "http://127.0.0.1:1/v1",
      ZEROROUTER_API_KEY: "",
    },
  });

  process.once("SIGTERM", () => next.kill("SIGTERM"));
  process.once("SIGINT", () => next.kill("SIGINT"));
  await once(next, "exit");
} finally {
  await database.stop();
}
