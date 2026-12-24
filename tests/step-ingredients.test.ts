// @vitest-environment node
import { expect, test } from "vitest";
import { matchStepIngredients } from "@/lib/cook-mode/step-ingredients";

/** The names matched in one step. "Sauce: butter" puts butter in the Sauce group. */
function match(step: string, names: readonly string[], group: string | null = null) {
  const ingredients = names.map((written) => {
    const [name, heading = null] = written.split(": ").toReversed();

    return { id: written, name, group: heading };
  });

  return matchStepIngredients([{ text: step, group }], ingredients)[0];
}

test.each([
  // Steps shorten names and change their number.
  ["Heat the oil.", ["extra-virgin olive oil"], ["extra-virgin olive oil"]],
  [
    "Add the tomato and bay leaf.",
    ["ripe tomatoes", "bay leaves"],
    ["ripe tomatoes", "bay leaves"],
  ],
  ["Brown the chicken.", ["chicken thighs", "chicken stock"], ["chicken thighs"]],
  ["Whisk in the egg.", ["large eggs", "eggplant"], ["large eggs"]],
  ["Season with salt.", ["Kosher salt and black pepper"], ["Kosher salt and black pepper"]],
  // The longest name wins, so a part of it is not a second ingredient.
  ["Add the coconut milk.", ["milk", "coconut milk"], ["coconut milk"]],
  ["Beat in the peanut butter.", ["butter", "peanut butter"], ["peanut butter"]],
  ["Add the sugar.", ["brown sugar", "sugar"], ["sugar"]],
  // Imports can leave amounts in the name.
  [
    "Melt the butter.",
    ["tablespoons/200 grams unsalted butter"],
    ["tablespoons/200 grams unsalted butter"],
  ],
])("%s", (step, names, expected) => {
  expect(match(step, names)).toEqual(expected);
});

test.each([
  ["either oil could be meant", "Heat the oil.", ["olive oil", "sesame oil"]],
  ["another kind of pepper", "Grind in black pepper.", ["red bell pepper"]],
  ["part of another word", "Grease the pan and price it.", ["rice", "peas"]],
  ["already mixed in earlier", "Fold in the flour mixture.", ["flour"]],
  ["a tool", "Use a rice cooker.", ["rice"]],
  ["a verb", "Cream the eggs.", ["heavy cream"]],
  ["a vague word", "Stir the sauce.", ["soy sauce"]],
])("leaves an ingredient out: %s", (_reason, step, names) => {
  expect(match(step, names)).not.toContain(names[0]);
});

test("an ingredient listed twice is taken from the step's own group", () => {
  const names = ["Dough: butter", "Icing: butter"];

  expect(match("Melt the butter.", names, "Icing")).toEqual(["Icing: butter"]);
  expect(match("Melt the butter.", names)).toEqual([]);
});

const other = (name: string) => ({ id: name, name, group: null });

test("without groups, a repeated ingredient is the one listed among the step's others", () => {
  const dough = { id: "dough butter", name: "butter", group: null };
  const icing = { id: "icing butter", name: "butter", group: null };

  const ingredients = [
    dough,
    ...["flour", "salt", "cinnamon", "oats"].map(other),
    icing,
    ...["powdered sugar", "milk"].map(other),
  ];

  const steps = ["Rub the butter into the flour.", "Beat butter with powdered sugar and milk."];

  expect(
    matchStepIngredients(
      steps.map((text) => ({ text, group: null })),
      ingredients,
    ),
  ).toEqual([
    ["dough butter", "flour"],
    ["icing butter", "powdered sugar", "milk"],
  ]);
});
