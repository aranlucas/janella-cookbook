import { randomBytes } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { z } from "zod";
import { MEMBER, MEMBER_PASSWORD } from "./support/member";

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

test("a second editor can recover a rejected draft alongside the latest recipe @isolated", async ({
  page,
  browser,
}) => {
  const title = `Toast ${randomBytes(8).toString("hex")}`;
  await saveManualRecipe(page, title);
  const detail = page.url();
  const edit = `${detail}/edit`;
  const second = await browser.newPage({ storageState: { cookies: [], origins: [] } });

  try {
    const session = await page.request.get("/api/auth/get-session");

    const { user } = z
      .object({ user: z.object({ email: z.string() }) })
      .parse(await session.json());

    const login = await second.request.post("/api/auth/sign-in/email", {
      headers: { Origin: new URL(detail).origin },
      data: { email: user.email, password: MEMBER_PASSWORD },
    });

    expect(login.ok()).toBe(true);

    await page.goto(edit);
    await second.goto(edit);
    const ingredient = "Ingredient 1 name";
    const step = second.getByLabel("Step 1 text");
    const update = second.getByRole("button", { name: "Update Recipe" });
    await page.getByLabel(ingredient, { exact: true }).fill("rye bread");
    await step.fill("Toast until golden.");
    await page.getByRole("button", { name: "Update Recipe" }).click();
    await expect(page).toHaveURL(detail);
    await update.click();
    await expect(second.getByRole("alert").filter({ hasText: "recipe changed" })).toBeVisible();
    await expect(step).toHaveValue("Toast until golden.");
    const loadLatest = second.getByRole("button", { name: "Load latest recipe" });
    await expect(loadLatest).toBeFocused();
    await loadLatest.click();
    const draft = second.getByLabel("Your unsaved draft");
    await expect(draft).toHaveValue(/Toast until golden\./);
    await second.reload();
    await expect(draft).toHaveValue(/Toast until golden\./);
    await expect(second.getByLabel(ingredient, { exact: true })).toHaveValue("rye bread");
    await expect(step).toHaveValue("Toast gently.");
    await step.fill("Toast until golden.");
    await update.click();
    await expect(second).toHaveURL(detail);
    await expect(second.getByText("rye bread", { exact: true })).toBeVisible();
    await expect(second.getByText("Toast until golden.", { exact: true })).toBeVisible();
    await second.goto(edit);
    await expect(step).toHaveValue("Toast until golden.");
    await expect(draft).toHaveCount(0);
  } finally {
    await second.close();
  }
});
