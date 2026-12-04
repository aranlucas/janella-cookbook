import { randomBytes } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { MEMBER } from "./support/member";

test.use({ storageState: MEMBER.state });

interface RecipeTimes {
  readonly prep: string;
  readonly cook: string;
}

async function saveManualRecipe(page: Page, title: string, times?: RecipeTimes) {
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
}

test("save, reopen and alphabetically browse matching recipes @isolated", async ({ page }) => {
  const marker = `journey${randomBytes(8).toString("hex")}`;

  await saveManualRecipe(page, `Zebra ${marker}`);
  await expect(page.getByText("Toast gently.", { exact: true })).toBeVisible();
  await saveManualRecipe(page, `Apple ${marker}`);

  await page.goto(`/recipes?q=${marker}&sort=title`);
  await expect(page.locator("main h3")).toHaveText([`Apple ${marker}`, `Zebra ${marker}`]);
  await page.getByRole("heading", { name: `Apple ${marker}`, exact: true }).click();
  await expect(page.getByText("Toast gently.", { exact: true })).toBeVisible();
  await expect(page.getByText("cardamom", { exact: true })).toBeVisible();
});

test("cleared preparation time stays cleared after editing and reopening @isolated", async ({
  page,
}) => {
  const title = `Timing ${randomBytes(8).toString("hex")}`;
  await saveManualRecipe(page, title, { prep: "10", cook: "20" });
  const editPath = `${new URL(page.url()).pathname}/edit`;

  await page.goto(editPath);
  const prepTime = page.getByLabel("Prep Time (min)");
  await expect(prepTime).toHaveValue("10");
  await prepTime.fill("");
  await page.getByRole("button", { name: "Update Recipe", exact: true }).click();
  await expect(page).not.toHaveURL(/\/edit$/);
  await expect(page.locator("dl > div").filter({ hasText: "Total" })).toContainText("20 min");

  await page.goto(editPath);
  await expect(page.getByLabel("Prep Time (min)")).toHaveValue("");
  await expect(page.getByLabel("Cook Time (min)")).toHaveValue("20");
});
