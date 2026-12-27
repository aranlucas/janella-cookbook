import { expect, type Page } from "@playwright/test";

interface RecipeTimes {
  readonly prep: string;
  readonly cook: string;
}

/** Shares a recipe through the form, with optional prep and cook minutes, and returns the path of its page. */
export async function shareRecipe(page: Page, title: string, times?: RecipeTimes) {
  await page.goto("/recipes/new");
  await page.getByRole("button", { name: /Manual Write/ }).click();
  await page.getByLabel("Recipe Title").fill(title);
  await page.getByLabel("Ingredient 1 name", { exact: true }).fill("cardamom");
  await page.getByLabel("Step 1 text").fill("Toast gently.");

  if (times) {
    await page.getByLabel("Prep Time (min)").fill(times.prep);
    await page.getByLabel("Cook Time (min)").fill(times.cook);
  }

  await page.getByRole("button", { name: "Save recipe", exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible({
    timeout: 20000,
  });

  return new URL(page.url()).pathname;
}
