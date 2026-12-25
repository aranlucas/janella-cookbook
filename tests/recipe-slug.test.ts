// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { generateUniqueSlug } from "@/lib/slug";
import { makeRecipe } from "./fixtures/recipe";

afterEach(() => vi.restoreAllMocks());

/** The slug a new recipe gets when the first `taken` choices belong to other recipes. */
async function slugFor(title: string, taken = 0) {
  const lookup = vi.spyOn(prisma.recipe, "findUnique").mockResolvedValue(null);

  for (let index = 0; index < taken; index += 1) {
    lookup.mockResolvedValueOnce(makeRecipe({ id: `other-${index}` }));
  }

  return (await generateUniqueSlug(title)).unwrapOr("no slug");
}

// A saved recipe's address is its slug, so ordinary titles must keep giving the same one.
test.each([
  ["Pantry tomato sauce", "pantry-tomato-sauce"],
  ["Mac & Cheese", "mac-and-cheese"],
  ["Crème brûlée (for 2)", "creme-brulee-for-2"],
  ["Grandma's  30-minute Phở", "grandmas-30-minute-pho"],
])("%s keeps its slug", async (title, slug) => {
  expect(await slugFor(title)).toBe(slug);
});

test.each([
  ['Verify <b>pie</b> & "quotes"', "verify-pie-and-quotes"],
  ["Soup<br>of the day", "soup-of-the-day"],
  ["Dinner in <30 minutes", "dinner-in-30-minutes"],
])("markup in %s is not spelled out", async (title, slug) => {
  expect(await slugFor(title)).toBe(slug);
});

// Without a slug the recipe would live at /recipe/, which is no page.
test.each(["🍕", "麻婆豆腐", "<b></b>"])(
  "%s, without a Latin letter or digit, still gets a slug",
  async (title) => {
    expect(await slugFor(title)).toBe("recipe");
    expect(await slugFor(title, 2)).toBe("recipe-2");
  },
);
