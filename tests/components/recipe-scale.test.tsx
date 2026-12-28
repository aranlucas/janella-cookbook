import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { IngredientList } from "@/components/recipe/ingredient-list";
import { RecipeScaleProvider } from "@/components/recipe/recipe-scale-provider";
import { ServingsControl } from "@/components/recipe/servings-control";
import { parseIngredientLine } from "@/lib/imports/ingredient-line";

afterEach(cleanup);

function ingredient(name: string, quantity: string | null) {
  return {
    id: name,
    recipeId: "recipe",
    name,
    quantity,
    unit: null,
    notes: null,
    group: null,
    sortOrder: 0,
  };
}

function renderRecipe(servings: string | null) {
  render(
    <RecipeScaleProvider servings={servings}>
      <ServingsControl />
      <IngredientList ingredients={[ingredient("eggs", "2"), ingredient("salt", "to taste")]} />
    </RecipeScaleProvider>,
  );
}

const shown = () => screen.getAllByRole("listitem").map((item) => item.textContent);

test("typing, stepping and resetting servings updates measured amounts only", () => {
  renderRecipe("4 servings");
  expect(shown()).toEqual(["2 eggs", "to taste salt"]);

  const input = screen.getByRole("spinbutton", { name: "Servings" });
  fireEvent.change(input, { target: { value: "7" } });
  expect(shown()).toEqual(["3 1/2 eggs", "to taste salt"]);

  fireEvent.click(screen.getByRole("button", { name: "More servings" }));
  expect(shown()).toEqual(["4 eggs", "to taste salt"]);

  // A blank field while retyping must not show zero or NaN amounts.
  fireEvent.change(input, { target: { value: "" } });
  expect(shown()).toEqual(["2 eggs", "to taste salt"]);

  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(input).toHaveProperty("value", "4");
});

test("doubling and resetting an imported range keeps mixed numbers together", () => {
  const line = "1-1/2 to 2-1/4 cups flour";
  const { name, quantity, unit } = parseIngredientLine(line);
  const flour = { ...ingredient(name, quantity ?? null), unit: unit ?? null };

  render(
    <RecipeScaleProvider servings="4 servings">
      <ServingsControl />
      <IngredientList ingredients={[flour]} />
    </RecipeScaleProvider>,
  );

  fireEvent.change(screen.getByRole("spinbutton", { name: "Servings" }), {
    target: { value: "8" },
  });
  expect(shown()).toEqual(["3 to 4 1/2 cups flour"]);

  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(shown()).toEqual([line]);
});

test("a recipe without a number of servings offers no control", () => {
  renderRecipe("a crowd");
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(shown()).toEqual(["2 eggs", "to taste salt"]);
});
