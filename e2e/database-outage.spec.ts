import { test, expect } from "@playwright/test";
import { Client } from "pg";
import { MEMBER } from "./support/member";

test.use({ storageState: MEMBER.state });

test("a failed database read is never cached as a missing recipe or an empty list @isolated", async ({
  page,
}) => {
  const database = new Client({ connectionString: process.env.DATABASE_URL });
  await database.connect();

  try {
    // Nobody has opened this recipe, so there is no stored copy to fall back on.
    await database.query(`
      INSERT INTO "Recipe" (id, "updatedAt", title, slug, "sourceType")
      VALUES ('outage', now(), 'Outage soup', 'outage-soup', 'MANUAL')
    `);
    // Recording a cook makes the home page due for a new read as well.
    await page.goto("/recipe/pantry-tomato-sauce");
    await page.getByRole("button", { name: /I Made This/ }).click();
    await expect(page.getByText("Recipe marked as cooked!")).toBeVisible();

    await database.query('ALTER TABLE "Recipe" RENAME TO "RecipeOffline"');

    try {
      expect((await page.request.get("/recipe/outage-soup")).status()).toBe(500);
      const home = await (await page.request.get("/")).text();
      expect(home).toContain("Recipes couldn’t load");
      expect(home).not.toContain("No recipes found");
    } finally {
      await database.query('ALTER TABLE "RecipeOffline" RENAME TO "Recipe"');
    }

    const recipe = await page.request.get("/recipe/outage-soup");
    expect(recipe.status()).toBe(200);
    expect(await recipe.text()).toContain("Outage soup");
    const home = await page.request.get("/");
    expect(home.status()).toBe(200);
    expect(await home.text()).toContain("Outage soup");

    // Once loaded, the default list no longer needs the database. Other views still do.
    await database.query('ALTER TABLE "Recipe" RENAME TO "RecipeOffline"');

    try {
      expect(await (await page.request.get("/")).text()).toContain("Outage soup");
      expect(await (await page.request.get("/?sort=title")).text()).toContain(
        "Recipes couldn’t load",
      );
    } finally {
      await database.query('ALTER TABLE "RecipeOffline" RENAME TO "Recipe"');
    }
  } finally {
    await database.end();
  }
});
