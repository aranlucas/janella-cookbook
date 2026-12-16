import { test, expect, type Page } from "@playwright/test";
import { MEMBER, OTHER_MEMBER } from "./support/member";

async function shareRecipe(page: Page, title: string) {
  await page.goto("/recipes/new");
  await page.getByRole("button", { name: /Manual Write/ }).click();
  await page.getByLabel("Recipe Title").fill(title);
  await page.getByLabel("Ingredient 1 name", { exact: true }).fill("cardamom");
  await page.getByLabel("Step 1 text").fill("Toast gently.");
  await page.getByRole("button", { name: "Save recipe", exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible({
    timeout: 20000,
  });

  return new URL(page.url()).pathname;
}

test("public registration and password access are closed @isolated", async ({ page }) => {
  expect((await page.request.get("/sign-up")).status()).toBe(404);
  await Promise.all(
    ["sign-up/email", "sign-in/email"].map(async (path) => {
      const response = await page.request.post("/api/auth/" + path, {
        data: { name: "Former cook", email: "former@example.test", password: "test-only-password" },
      });

      expect(response.status()).toBe(404);
    }),
  );
});

test("a member can sign out and is sent back to the share prompt @isolated", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: "playwright/.cache/signout.json" });
  const page = await context.newPage();
  await page.goto("/recipes/new");
  await page.getByRole("button", { name: "Account menu for Signout Tester" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Frecipes%2Fnew$/);
  await context.close();
});

// Everyone reads; only the cook who shared a recipe changes it; favorites are each member's own.
test("another member can read and favorite a recipe but not change it @isolated", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const title = `Shared ${Date.now()}`;
  const author = await browser.newContext({ storageState: MEMBER.state });
  const other = await browser.newContext({ storageState: OTHER_MEMBER.state });
  const visitor = await browser.newContext();

  const authorPage = await author.newPage();
  const recipePath = await shareRecipe(authorPage, title);

  await expect(authorPage.getByRole("link", { name: MEMBER.name })).toBeVisible();
  await expect(authorPage.getByRole("button", { name: "Edit recipe" })).toBeVisible();

  const otherPage = await other.newPage();
  await otherPage.goto(recipePath);
  await expect(otherPage.getByText("Toast gently.", { exact: true })).toBeVisible();
  await expect(otherPage.getByRole("button", { name: "Edit recipe" })).toHaveCount(0);
  await expect(otherPage.getByRole("button", { name: "Delete recipe" })).toHaveCount(0);
  await otherPage.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(otherPage.getByRole("button", { name: "Favorited", exact: true })).toBeVisible();
  await otherPage.goto("/favorites");
  await expect(otherPage.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await otherPage.goto(`${recipePath}/edit`);
  await expect(otherPage.getByText("This recipe is not yours to edit")).toBeVisible();
  await expect(otherPage.getByLabel("Recipe Title")).toHaveCount(0);

  // The author never favorited it, so the other member's heart must not appear on their list.
  await authorPage.goto("/favorites");
  const authorFavorites = authorPage.locator("main");
  await expect(
    authorFavorites
      .locator('a[href^="/recipe/"]')
      .or(authorFavorites.getByText("No favorites yet"))
      .first(),
  ).toBeVisible();
  await expect(authorFavorites.getByRole("heading", { name: title, exact: true })).toHaveCount(0);

  const visitorPage = await visitor.newPage();
  await visitorPage.goto(recipePath);
  await expect(visitorPage.getByText("Toast gently.", { exact: true })).toBeVisible();
  await expect(visitorPage.getByRole("button", { name: "Edit recipe" })).toHaveCount(0);
  await visitorPage.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(visitorPage.getByText("Sign in to keep your own favorites.")).toBeVisible();
  expect((await visitor.request.get("/api/recipes?favorite=true")).status()).toBe(401);
  await visitorPage.goto(`${recipePath}/edit`);
  await expect(visitorPage).toHaveURL(/\/sign-in\?next=/);

  await Promise.all([author.close(), other.close(), visitor.close()]);
});
