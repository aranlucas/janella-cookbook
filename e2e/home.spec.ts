import { test, expect } from "@playwright/test";

test.describe("Home page", () => {
  test("header has navigation links", async ({ page }) => {
    await page.goto("/");

    const header = page.locator("header");
    await expect(header).toBeVisible();

    // Desktop nav links
    await expect(header.getByRole("link", { name: "Recipes" })).toHaveAttribute("href", "/");
  });

  test("footer has navigation links and copyright", async ({ page }) => {
    await page.goto("/");

    const footer = page.locator("footer");
    await expect(footer).toBeVisible();
    await expect(footer.getByRole("heading", { name: /Janella's/ })).toBeVisible();
    await expect(footer.getByRole("link", { name: "All Recipes" })).toHaveAttribute("href", "/");
    await expect(footer.getByRole("link", { name: "By Category" })).toHaveAttribute(
      "href",
      "/categories",
    );
    await expect(footer.getByRole("link", { name: "Favorites" })).toHaveAttribute(
      "href",
      "/favorites",
    );
    await expect(footer.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );

    // Copyright with current year
    const year = new Date().getFullYear().toString();
    await expect(footer.getByText(new RegExp(`© ${year}`))).toBeVisible();
  });
});
