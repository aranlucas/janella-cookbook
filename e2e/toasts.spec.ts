import { test, expect, type Locator, type Page } from "@playwright/test";
import { MEMBER } from "./support/member";

test.use({ storageState: MEMBER.state });

const PHONE = { width: 390, height: 844 };
const LAPTOP = { width: 1280, height: 720 };

/** Hovering keeps a toast open, so one that covers a button can block it for as long as you try. */
async function expectClearOfToast(page: Page, message: string, control: Locator) {
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: message });
  await expect(toast).toBeVisible();
  // Measure where the toast comes to rest, not where it slides in from.
  await toast.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished)),
  );

  const toastBox = await toast.boundingBox();
  const controlBox = await control.boundingBox();

  if (!toastBox || !controlBox) {
    throw new Error("The toast and the control must both be on screen.");
  }

  const isApart =
    toastBox.y + toastBox.height <= controlBox.y ||
    controlBox.y + controlBox.height <= toastBox.y ||
    toastBox.x + toastBox.width <= controlBox.x ||
    controlBox.x + controlBox.width <= toastBox.x;

  expect(isApart, JSON.stringify({ toastBox, controlBox })).toBe(true);
}

for (const [name, viewport] of Object.entries({ phone: PHONE, laptop: LAPTOP })) {
  test.describe(name, () => {
    test.use({ viewport });

    test("a toast leaves the cook mode controls free @isolated", async ({ page }) => {
      await page.goto("/recipe/pantry-tomato-sauce");
      await page.getByRole("button", { name: "Start cooking" }).first().click();
      await page.getByRole("button", { name: "Finish" }).click();
      await page.getByRole("button", { name: "I Made This" }).click();

      const message = "Recipe marked as cooked!";
      await expectClearOfToast(page, message, page.getByRole("button", { name: "Back to recipe" }));
      await expectClearOfToast(
        page,
        message,
        page.getByRole("button", { name: "Leave cook mode" }),
      );
    });
  });
}

test.describe("phone", () => {
  test.use({ viewport: PHONE });

  test("a toast leaves the recipe form's save button free @isolated", async ({ page }) => {
    await page.goto("/recipes/new");
    await page.getByRole("button", { name: /Manual Write/ }).click();
    await page.getByLabel("Bulk add (one ingredient per line)").fill("2 cups lentils");
    await page.getByRole("button", { name: "Add Lines" }).first().click();

    await expectClearOfToast(
      page,
      "Added 1 ingredient",
      page.getByRole("button", { name: "Save recipe", exact: true }),
    );
  });

  test("a toast leaves the recipe's actions, the header and a running timer free @isolated", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "janella_cook_mode",
        JSON.stringify({
          progress: {},
          timers: [
            {
              id: "simmer",
              recipeSlug: "pantry-tomato-sauce",
              recipeTitle: "Pantry tomato sauce",
              label: "Simmer",
              place: "Step 1",
              endsAt: Date.now() + 600_000,
              pausedAt: null,
              extendMs: 60_000,
            },
          ],
        }),
      );
    });
    await page.goto("/recipe/pantry-tomato-sauce");
    await expect(page.getByRole("complementary", { name: "Cooking timers" })).toBeVisible();
    await page.getByRole("button", { name: "Add to Shopping List" }).click();

    const message = "Added 1 ingredient to shopping list";

    await Promise.all(
      [
        page.getByRole("button", { name: "Add to Shopping List" }),
        page.getByRole("button", { name: "Shopping list", exact: true }),
        page.getByRole("complementary", { name: "Cooking timers" }),
      ].map((control) => expectClearOfToast(page, message, control)),
    );
  });
});
