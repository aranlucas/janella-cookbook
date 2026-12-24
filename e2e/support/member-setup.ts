import { request, type FullConfig } from "@playwright/test";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { startPostgres } from "../../tests/support/postgres";
import { AUTH_SECRET, MEMBER, OTHER_MEMBER, RENAMED_MEMBER } from "./member";

// Starts the isolated suite's database and fills it with the test members and one recipe.
export default async function setup(config: FullConfig) {
  const { baseURL } = config.projects[0].use;
  const database = await startPostgres();

  // Playwright passes this environment to the app it builds and starts next.
  process.env.DATABASE_URL = database.url;

  try {
    await createFixtures(database.url, baseURL);
  } catch (error) {
    await database.stop();
    throw error;
  }

  return database.stop;
}

export async function createFixtures(connectionString: string, baseURL: string | undefined) {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    // Browsing tests need a recipe to open and a category to count.
    await db.recipe.create({
      data: {
        title: "Pantry tomato sauce",
        slug: "pantry-tomato-sauce",
        sourceType: "MANUAL",
        course: "SAUCE",
        searchText: "pantry tomato sauce",
        ingredients: { create: { quantity: "2", unit: "cups", name: "tomatoes" } },
        instructions: { create: { text: "Simmer until thick." } },
      },
    });

    const auth = betterAuth({
      baseURL,
      secret: AUTH_SECRET,
      advanced: { cookiePrefix: "janella-shared" },
      database: prismaAdapter(db, { provider: "postgresql" }),
      plugins: [testUtils()],
    });

    const { test } = await auth.$context;
    await Promise.all(
      [
        MEMBER,
        OTHER_MEMBER,
        RENAMED_MEMBER,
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
