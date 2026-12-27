import { test, expect } from "@playwright/test";

test.describe("Favorites page", () => {
  test("renders the favorites page with heading", async ({ page }) => {
    await page.goto("/favorites");

    await expect(page.getByRole("heading", { name: "Your Favorites", exact: true })).toBeVisible();
    await expect(page.getByText("The recipes you keep coming back to.")).toBeVisible();
  });

  // Favorites belong to an account, so a visitor is offered a way in instead of a shared list.
  test("asks a visitor to sign in and returns them to their favorites", async ({ page }) => {
    await page.goto("/favorites");

    const main = page.locator("main");

    await expect(main.getByText("Your favorites live with your account")).toBeVisible();
    await expect(main.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute(
      "href",
      "/sign-in?next=%2Ffavorites",
    );
    await expect(main.locator('a[href^="/recipe/"]')).toHaveCount(0);
  });

  test("breadcrumbs show correct path", async ({ page }) => {
    await page.goto("/favorites");

    const breadcrumb = page.getByLabel("breadcrumb");
    await expect(breadcrumb.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(breadcrumb.getByText("Your Favorites")).toBeVisible();
  });
});
