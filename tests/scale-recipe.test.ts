// @vitest-environment node
import { describe, expect, test } from "vitest";
import { readServings, scaleQuantity, scaleServings } from "@/lib/scale-recipe";

describe("scaleQuantity", () => {
  test.each([
    // Whole numbers become kitchen fractions, not long decimals.
    ["2", 2, "4"],
    ["1", 1 / 2, "1/2"],
    ["1", 1 / 3, "1/3"],
    ["3", 3 / 4, "2 1/4"],
    // Each written form keeps its style.
    ["1/2", 2, "1"],
    ["1 1/2", 2, "3"],
    ["1 1/2", 1 / 2, "3/4"],
    ["1-1/2 cups", 2, "3 cups"],
    ["1-1⁄2", 1 / 2, "3/4"],
    ["2-½", 1 / 2, "1¼"],
    ["½", 3, "1½"],
    ["1½", 1 / 2, "¾"],
    ["1.5", 1 / 2, "0.75"],
    ["1,5", 1 / 2, "0,75"],
    ["1,000", 2, "2000"],
    // Both ends of a range scale.
    ["2-3", 2, "4-6"],
    ["1/2-3/4", 2, "1-1 1/2"],
    ["1-1/2–2-1/2", 2, "3–5"],
    ["1/2 – 3/4", 2, "1 – 1 1/2"],
    ["1 to 2", 3, "3 to 6"],
    // Three thirds make a whole instead of 0.99.
    ["1/3", 3, "1"],
    ["2/3", 3 / 2, "1"],
    // No kitchen fraction is close, or the amount is too large for one to matter.
    ["1", 1 / 7, "0.143"],
    ["250", 2 / 3, "167"],
    // Text after the amount stays, and a size in parentheses is not an amount.
    ["2 cups", 2, "4 cups"],
    ["1 (14 oz) can", 2, "2 (14 oz) can"],
  ])("%s × %d is %s", (quantity, factor, expected) => {
    expect(scaleQuantity(quantity, factor)).toBe(expected);
  });

  test.each([
    "to taste",
    "a pinch",
    "",
    "2-inch",
    "1½-inch",
    "1-1/2-inch",
    "0-1/2",
    "1/0",
    "1-1/2 to 2-1/0 cups",
    "1 cup + 2 tbsp",
  ])("leaves '%s' as written", (quantity) => {
    expect(scaleQuantity(quantity, 2)).toBe(quantity);
  });

  test("does not reformat a recipe that is not scaled", () => {
    expect(scaleQuantity("1.50", 1)).toBe("1.50");
  });
});

describe("servings", () => {
  test.each([
    ["4", 4, "8"],
    ["24 cookies", 24, "48 cookies"],
    ["Makes 1-1/2 dozen", 1.5, "Makes 3 dozen"],
    ["Serves 4-6", 4, "Serves 8-12"],
    ["Makes 1 (9-inch) pie", 1, "Makes 2 (9-inch) pie"],
    ["1 9-inch pie", 1, "2 9-inch pie"],
    ["12 ounces", 12, "24 ounces"],
    ["2 x 9-inch loaves", 2, "4 x 9-inch loaves"],
    ["12-15 cookies", 12, "24-30 cookies"],
    ['Makes 12 "everything" bagels', 12, 'Makes 24 "everything" bagels'],
  ])("'%s' is written for %d and doubles to '%s'", (servings, base, doubled) => {
    expect(readServings(servings)).toBe(base);
    expect(scaleServings(servings, 2)).toBe(doubled);
  });

  // "One" is the yield here. Nine is the size of the pan.
  test.each([
    "Makes one 9-inch pie",
    "One 9x13-inch pan",
    "one 8½-inch loaf",
    "one 23 cm cake",
    "One 12-ounce jar",
    'one 9" pie',
  ])("the size in '%s' is not a number of servings", (servings) => {
    expect(readServings(servings)).toBeNull();
    expect(scaleServings(servings, 2)).toBe(servings);
  });

  test.each([null, "", "a crowd", "0", "1/0"])("%s has no number to scale from", (servings) => {
    expect(readServings(servings)).toBeNull();
  });

  test("an invalid fraction leaves the whole yield range alone", () => {
    const yieldRange = "Makes 1-1/2 to 2-1/0 dozen";

    expect(readServings(yieldRange)).toBeNull();
    expect(scaleServings(yieldRange, 2)).toBe(yieldRange);
  });
});
