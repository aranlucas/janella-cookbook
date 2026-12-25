import { test, expect } from "@playwright/test";

test.describe("About page", () => {
  test("renders about page content", async ({ page }) => {
    await page.goto("/about");

    await expect(page.getByRole("heading", { name: "About the kitchen" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "How the library works" })).toBeVisible();
  });
});

test.describe("Privacy page", () => {
  test("renders privacy policy", async ({ page }) => {
    await page.goto("/privacy");

    await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
  });
});

test.describe("Terms page", () => {
  test("renders terms of service", async ({ page }) => {
    await page.goto("/terms");

    await expect(
      page.getByRole("heading", { level: 1, name: "Terms of Service", exact: true }),
    ).toBeVisible();
  });
});
