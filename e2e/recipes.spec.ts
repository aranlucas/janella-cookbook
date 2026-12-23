import { test, expect, type Page } from "@playwright/test";
import { DEPLOYED } from "./support/member";

async function openRecipeGrid(page: Page) {
  const response = await page.goto("/");
  expect(response?.status(), "The recipe page should load successfully").toBe(200);

  const firstRecipe = page.locator('a[href^="/recipe/"]').first();
  const empty = page.getByRole("heading", { name: "No recipes found" });
  const unavailable = page.getByRole("alert").filter({ hasText: "Recipes couldn’t load" });
  const loaded = firstRecipe.or(empty);

  // Database wake-up can take 5–10 seconds. Fail on a terminal error as soon as it appears.
  await expect(loaded.or(unavailable)).toBeVisible({ timeout: 15_000 });
  expect(await unavailable.count(), "The recipe list returned a read error").toBe(0);
  await expect(loaded).toBeVisible();

  return firstRecipe;
}

test.describe("Recipes page", () => {
  test("renders the all recipes page with title and search", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "All Recipes" })).toBeVisible();
    await expect(
      page.getByRole("searchbox", { name: "Search within collection..." }),
    ).toBeVisible();
  });

  test("displays recipe cards or empty state", async ({ page }) => {
    await openRecipeGrid(page);
  });

  test("search within recipes redirects with query param", async ({ page }) => {
    await page.goto("/");

    const searchInput = page.getByRole("searchbox", { name: "Search within collection..." });
    await searchInput.fill("chicken");
    await searchInput.press("Enter");

    await page.waitForURL("**/?q=chicken");
    await expect(page).toHaveURL(/\/\?q=chicken/);
  });
});

test.describe("Recipe detail page", () => {
  test("navigating to a recipe from the grid shows detail", async ({ page }) => {
    const firstRecipeLink = await openRecipeGrid(page);
    const hasRecipes = (await firstRecipeLink.count()) > 0;

    // The isolated suite always has a recipe, so only a deployment may skip.
    test.skip(DEPLOYED && !hasRecipes, "The deployed database has no recipes.");

    const href = await firstRecipeLink.getAttribute("href");

    if (!href) {
      throw new Error("Recipe card is missing its destination");
    }

    await firstRecipeLink.click();
    await page.waitForURL(`**${href}`);

    // Recipe detail page elements
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ingredients" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Instructions" })).toBeVisible();
  });
});
