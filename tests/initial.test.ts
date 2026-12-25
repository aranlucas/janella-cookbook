import { expect, test } from "vitest";
import { initial } from "@/lib/utils";

// Half of an emoji shows as a broken character.
test.each([
  ["  pantry sauce", "P"],
  ["élan", "É"],
  ["🍕 night", "🍕"],
  ["  ", ""],
])("the initial of %j is %j", (name, letter) => {
  expect(initial(name)).toBe(letter);
});
