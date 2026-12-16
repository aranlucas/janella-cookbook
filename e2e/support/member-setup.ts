import { request, type FullConfig } from "@playwright/test";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { MEMBER, OTHER_MEMBER } from "./member";

// Only the isolated suite has direct access to its local fixture database.
export default async function setup(config: FullConfig) {
  const { baseURL } = config.projects[0].use;
  const connectionString = process.env.DATABASE_URL;
  const local = new Set(["localhost", "127.0.0.1"]);

  if (
    !baseURL ||
    !connectionString ||
    !local.has(new URL(baseURL).hostname) ||
    !local.has(new URL(connectionString).hostname)
  ) {
    throw new Error("Use a local app and database for isolated tests.");
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    const auth = betterAuth({
      baseURL,
      advanced: { cookiePrefix: "janella-shared" },
      database: prismaAdapter(db, { provider: "postgresql" }),
      plugins: [testUtils()],
    });

    const { test } = await auth.$context;
    await Promise.all(
      [
        MEMBER,
        OTHER_MEMBER,
        { name: "Signout Tester", state: "playwright/.cache/signout.json" },
      ].map(async (member) => {
        const user = await test.saveUser(
          test.createUser({ name: member.name, email: crypto.randomUUID() + "@example.test" }),
        );

        const { cookies } = await test.login({ userId: user.id });

        const client = await request.newContext({
          baseURL,
          storageState: {
            cookies: cookies.map((c) => ({
              ...c,
              httpOnly: true,
              secure: false,
              sameSite: "Lax",
              expires: -1,
            })),
            origins: [],
          },
        });

        await client.storageState({ path: member.state });
        await client.dispose();
      }),
    );
  } finally {
    await db.$disconnect();
  }
}
