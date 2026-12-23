import { test, expect } from "@playwright/test";
import { MEMBER } from "./support/member";

// Sharing needs an account, and live checks never create one, so intake runs isolated.
test.use({ storageState: MEMBER.state });

test.describe("Recipe intake @isolated", () => {
  test("offers all sources and preserves manual drafts across source changes and reloads", async ({
    page,
  }) => {
    await page.goto("/recipes/new");
    await expect(page.getByRole("heading", { name: "Share a Recipe" })).toBeVisible();
    await Promise.all(
      [/Link Website/, /Photo Recipe/, /Text Paste/, /Manual Write/].map((name) =>
        expect(page.getByRole("button", { name })).toBeVisible(),
      ),
    );
    await page.getByRole("button", { name: /Manual Write/ }).click();
    await page.getByLabel("Recipe Title").fill("My saved draft");
    await page.getByRole("button", { name: /Link Website/ }).click();
    await page.getByRole("button", { name: /Manual Write/ }).click();
    await expect(page.getByLabel("Recipe Title")).toHaveValue("My saved draft");
    await page.reload();
    await page.getByRole("button", { name: /Manual Write/ }).click();
    await expect(page.getByLabel("Recipe Title")).toHaveValue("My saved draft");
  });
  test("saves a manual recipe without optional times and reopens persisted content", async ({
    page,
  }) => {
    const title = `QA Recipe ${Date.now()}`;
    await page.goto("/recipes/new");
    await page.getByRole("button", { name: /Manual Write/ }).click();
    await page.getByLabel("Recipe Title").fill(title);
    await page.getByLabel("Ingredient 1 name", { exact: true }).fill("cardamom");
    await page.getByLabel("Ingredient 1 quantity").fill("2");
    await page.getByLabel("Step 1 text").fill("Toast the cardamom gently.");
    await page.getByRole("button", { name: "Save recipe", exact: true }).click();
    await expect(page).toHaveURL(/\/recipe\//, { timeout: 20000 });
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Toast the cardamom gently.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Edit recipe", exact: true }).click();
    await expect(page.getByLabel("Recipe Title")).toHaveValue(title);
    await page.getByLabel("Ingredient 1 name", { exact: true }).fill("saffron");
    await page.getByRole("button", { name: "Update Recipe", exact: true }).click();
    await expect(page).not.toHaveURL(/\/edit$/);
    await expect(page.getByText("saffron", { exact: true })).toBeVisible();
  });
  test("an unreadable file preserves pasted recipe text and offers recovery", async ({ page }) => {
    await page.goto("/recipes/new");
    await page.getByRole("button", { name: /Text Paste/ }).click();
    const text = page.getByLabel("Recipe text", { exact: true });
    await text.fill("Toast the bread until golden.");
    await page.evaluate(() => {
      File.prototype.text = () =>
        Promise.reject(new DOMException("File unavailable", "NotReadableError"));
    });
    await page.getByLabel(/Or open a plain-text file/).setInputFiles({
      name: "toast.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("unavailable"),
    });
    await expect(page.getByRole("alert").filter({ hasText: "Try pasting its text" })).toBeVisible();
    await expect(text).toHaveValue("Toast the bread until golden.");
  });
  test("rejects unsupported photo files without losing the source selection", async ({ page }) => {
    await page.goto("/recipes/new");
    await page.getByRole("button", { name: /Photo Recipe/ }).click();
    await page.getByLabel("Recipe photo", { exact: true }).setInputFiles({
      name: "recipe.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("invalid"),
    });
    await expect(page.getByRole("alert").filter({ hasText: "JPEG, PNG or WebP" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Review recipe", exact: true })).toBeDisabled();
  });
  test("empty manual submission displays actionable errors", async ({ page }) => {
    await page.goto("/recipes/new");
    await page.getByRole("button", { name: /Manual Write/ }).click();
    await page.getByRole("button", { name: "Save recipe", exact: true }).click();
    await expect(page.getByText("Recipe title is required", { exact: true })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "highlighted fields" })).toBeVisible();
  });
});

test("intake remains usable on a narrow screen @isolated", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/recipes/new");
  await [/Link Website/, /Photo Recipe/, /Text Paste/, /Manual Write/].reduce(
    async (previous, name) => {
      await previous;
      await page.getByRole("button", { name }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      );
    },
    Promise.resolve(),
  );
  await page.getByRole("button", { name: /Photo Recipe/ }).click();
  await page.screenshot({ path: test.info().outputPath("intake-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: /Link Website/ }).click();
  await page.screenshot({ path: test.info().outputPath("intake-desktop.png"), fullPage: true });
});
