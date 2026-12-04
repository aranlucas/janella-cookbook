import { test, expect } from "@playwright/test";

test.describe("Navigation", () => {
  test("header logo navigates to home", async ({ page }) => {
    await page.goto("/recipes");

    const logoLink = page.locator('header a[href="/"]');
    await logoLink.click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("footer links navigate correctly", async ({ page }) => {
    await page.goto("/");

    const footer = page.locator("footer");

    // Navigate to About
    await footer.getByRole("link", { name: "About the kitchen" }).click();
    await expect(page).toHaveURL(/\/about/);
  });

  // Reading is open; sharing needs an account. The visitor returns to the intake after signing in.
  test("Share a recipe sends a visitor to sign in, keeping the destination", async ({ page }) => {
    await page.goto("/");
    await page.locator("header").getByRole("link", { name: "Share a recipe" }).click();

    await expect(page).toHaveURL(/\/sign-in\?next=%2Frecipes%2Fnew$/);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(
      page.locator("main").getByRole("link", { name: "Create an account" }),
    ).toHaveAttribute("href", "/sign-up?next=%2Frecipes%2Fnew");
  });

  test("quick tag on home navigates to recipes with query", async ({ page }) => {
    await page.goto("/");

    await page.locator('a[href="/recipes?q=Pasta"]').first().click();
    await expect(page).toHaveURL(/\/recipes\?q=Pasta/);
  });

  test("all core pages return 200", async ({ request }) => {
    const routes = [
      "/",
      "/recipes",
      "/search",
      "/categories",
      "/favorites",
      // A visitor is sent on to sign in.
      "/recipes/new",
      "/sign-in",
      "/sign-up",
      "/about",
      "/privacy",
      "/terms",
    ];

    await Promise.all(
      routes.map(async (route) => {
        const response = await request.get(route);
        expect(response.ok(), `Expected ${route} to return 200, got ${response.status()}`).toBe(
          true,
        );
      }),
    );
  });
});
