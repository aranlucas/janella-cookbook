import { expect, test } from "vitest";
import { initial } from "@/lib/utils";

// Part of an emoji shows as a broken character.
test.each([
  ["  pantry sauce", "P"],
  ["élan", "É"],
  ["🍕 night", "🍕"],
  ["🇫🇷 onion soup", "🇫🇷"],
  ["👩‍🍳 chef's pick", "👩‍🍳"],
  ["  ", ""],
])("the initial of %j is %j", (name, letter) => {
  expect(initial(name)).toBe(letter);
});
