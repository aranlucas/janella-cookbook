// The verify skill holds the production build open for a browser and an MCP client. Playwright's
// global setup cannot do that: it stops its database when the run ends, and it signs no MCP token.
// Usage: node --import jiti/register e2e/verify/prepare.ts database <origin>
//        node --import jiti/register e2e/verify/prepare.ts token <origin> <folder>
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { z } from "zod";
import { issuer } from "../../lib/upstream-auth";
import { prismaCli } from "../../tests/support/postgres";
import { createFixtures } from "../support/member-setup";

const [command, origin, folder] = z
  .union([
    z.tuple([z.literal("database"), z.url()]),
    z.tuple([z.literal("token"), z.url(), z.string().min(1)]),
  ])
  .parse(process.argv.slice(2));

if (command === "database") {
  // The run's own container. Never the caller's database: only a loopback address is accepted.
  const url = z
    .string()
    .regex(/^postgresql:\/\/verify:verify@127\.0\.0\.1:\d+\/verify$/)
    .parse(process.env.DATABASE_URL);

  await prismaCli(url, ["migrate", "deploy"]);
  await createFixtures(url, origin);
} else {
  // Stands in for shared Auth: outside.ts answers its key set with the public half.
  const { publicKey, privateKey } = await generateKeyPair("RS256");

  const token = await new SignJWT({ client_id: "verify", scope: "cookbook:access" })
    .setProtectedHeader({ alg: "RS256", typ: "at+jwt" })
    .setIssuer(issuer)
    .setAudience(`${origin}/api/mcp`)
    .setSubject("verify-cook")
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(privateKey);

  const keys = [{ ...(await exportJWK(publicKey)), alg: "RS256" }];
  await writeFile(join(folder, "jwks.json"), JSON.stringify({ keys }));
  await writeFile(join(folder, "token"), token);
}
