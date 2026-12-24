import { test, expect } from "@playwright/test";
import { Client } from "pg";

test("a failed database read is never cached as a missing recipe @isolated", async ({
  request,
}) => {
  const database = new Client({ connectionString: process.env.DATABASE_URL });
  await database.connect();

  try {
    // Nobody has opened this recipe, so there is no stored copy to fall back on.
    await database.query(`
      INSERT INTO "Recipe" (id, "updatedAt", title, slug, "sourceType")
      VALUES ('outage', now(), 'Outage soup', 'outage-soup', 'MANUAL')
    `);
    await database.query('ALTER TABLE "Recipe" RENAME TO "RecipeOffline"');

    try {
      expect((await request.get("/recipe/outage-soup")).status()).toBe(500);
    } finally {
      await database.query('ALTER TABLE "RecipeOffline" RENAME TO "Recipe"');
    }

    const recipe = await request.get("/recipe/outage-soup");
    expect(recipe.status()).toBe(200);
    expect(await recipe.text()).toContain("Outage soup");
  } finally {
    await database.end();
  }
});
