import { randomBytes } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { MEMBER } from "./support/member";

test.use({ storageState: MEMBER.state, viewport: { width: 390, height: 844 } });

/** Saves a three-step soup for 4 and stays on its page. */
async function saveSoup(page: Page) {
  const title = `Soup ${randomBytes(8).toString("hex")}`;

  await page.goto("/recipes/new");
  await page.getByRole("button", { name: /Manual Write/ }).click();
  await page.getByLabel("Recipe Title").fill(title);
  await page.getByLabel("Servings").fill("4 servings");
  await page.getByLabel("Ingredient 1 quantity").fill("2");
  await page.getByLabel("Ingredient 1 unit").fill("cups");
  await page.getByLabel("Ingredient 1 name", { exact: true }).fill("red lentils");
  await page.getByRole("button", { name: "Add Ingredient" }).click();
  await page.getByLabel("Ingredient 2 quantity").fill("1");
  await page.getByLabel("Ingredient 2 name", { exact: true }).fill("lemon");
  await page.getByLabel("Step 1 text").fill("Rinse the lentils.");
  await page.getByRole("button", { name: "Add Step" }).first().click();
  await page.getByLabel("Step 2 text").fill("Simmer for 10 minutes.");
  await page.getByRole("button", { name: "Add Step" }).first().click();
  await page.getByLabel("Step 3 text").fill("Squeeze in the lemon.");
  await page.getByRole("button", { name: "Save recipe", exact: true }).click();
  await expect(page).toHaveTitle(`${title} | Cookbook`, { timeout: 20_000 });

  return title;
}

const step = (page: Page, number: number) =>
  page.getByRole("heading", { name: `Step ${number} of 3` });

test("cook a recipe on a phone, with a timer that survives a reload and rings on another step @isolated", async ({
  page,
}) => {
  await saveSoup(page);
  await page.clock.install();

  await page.getByRole("spinbutton", { name: "Servings" }).fill("8");
  await page.getByRole("button", { name: "Start cooking" }).first().click();
  await expect(step(page, 1)).toBeVisible();
  await expect(page.getByRole("region", { name: "For this step" })).toContainText(
    "4 cups red lentils",
  );

  const next = page.getByRole("button", { name: "Next", exact: true });
  await next.click();
  await page.getByRole("button", { name: "Start 10 min" }).click();
  await next.click();
  await expect(step(page, 3)).toBeVisible();

  const timers = page.getByRole("list", { name: "Timers" });
  await expect(timers).toContainText("Simmer");
  await expect(timers).toContainText("Step 2");

  // The page is closed for four minutes, so counting ticks would leave ten.
  await page.clock.fastForward("04:00");
  await page.reload();
  await expect(step(page, 3)).toBeVisible();
  await expect(timers).toContainText(/[56]:\d\d/);
  await expect(page.getByRole("region", { name: "For this step" })).toContainText("2 lemon");

  await page.clock.fastForward("07:00");
  await expect(page.getByRole("alert").filter({ hasText: "Simmer" })).toHaveText(
    "Time’s up: Simmer, Step 2.",
  );
  await expect(step(page, 3)).toBeVisible();
  await page.getByRole("button", { name: "Done with Simmer" }).click();
  await expect(timers).toHaveCount(0);

  await page.getByRole("button", { name: "Finish" }).click();
  await page.getByRole("button", { name: "I Made This" }).click();
  await expect(page.getByRole("button", { name: "Added to the count" })).toBeVisible();
  await page.getByRole("button", { name: "Back to recipe" }).click();
  await expect(page.getByRole("button", { name: /I Made This.*1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start cooking" }).first()).toBeVisible();
});

test("an accidental Back keeps the step and shows the running timer on the page @isolated", async ({
  page,
}) => {
  const title = await saveSoup(page);

  await page.getByRole("button", { name: "Start cooking" }).first().click();
  await expect(step(page, 1)).toBeVisible();

  // The whole view works from the keyboard.
  await page.keyboard.press("ArrowRight");
  await expect(step(page, 2)).toBeVisible();
  await page.getByRole("button", { name: "Start 10 min" }).press("Enter");
  await page.getByRole("button", { name: "Pause timer for Simmer" }).press("Enter");
  await expect(page.getByRole("button", { name: "Resume timer for Simmer" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Pause timer for Simmer" })).toBeFocused();

  await page.goBack();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  const dock = page.getByRole("complementary", { name: "Cooking timers" });
  await expect(dock).toContainText("Simmer");

  await page.getByRole("button", { name: "Resume at step 2" }).first().click();
  await expect(step(page, 2)).toBeVisible();
  await page.getByRole("button", { name: "Leave cook mode" }).click();
  await expect(step(page, 2)).toHaveCount(0);

  // Another page still shows the timer, and leads back to the step.
  await page.goto("/categories");
  await dock.getByRole("link", { name: /Simmer/ }).click();
  await expect(step(page, 2)).toBeVisible();
});

test("a visitor can cook through a recipe but is not offered the count @isolated", async ({
  browser,
}) => {
  const page = await browser.newPage({ storageState: { cookies: [], origins: [] } });

  try {
    await page.goto("/recipe/pantry-tomato-sauce");
    await page.getByRole("button", { name: "Start cooking" }).first().click();
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("heading", { name: "That’s every step" })).toBeVisible();
    // The pressed button is gone, so keyboard and screen-reader users land on the new content.
    await expect(page.locator(":focus")).toHaveText(/That’s every step/);
    await expect(page.getByRole("button", { name: "Back to recipe" })).toBeVisible();
    await expect(page.getByRole("button", { name: "I Made This" })).toHaveCount(0);
  } finally {
    await page.close();
  }
});
