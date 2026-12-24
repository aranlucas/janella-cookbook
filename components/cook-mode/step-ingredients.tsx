"use client";

import { IngredientText } from "@/components/recipe/ingredient-text";
import { useRecipeScale } from "@/components/recipe/recipe-scale-context";
import type { Ingredient } from "@/types/recipe";

interface StepIngredientsProps {
  readonly ingredients: readonly Ingredient[];
  /** Other steps, counted from 1, that name each ingredient. Its amount is for all of them. */
  readonly otherSteps: ReadonlyMap<string, readonly number[]>;
}

const list = new Intl.ListFormat("en", { type: "conjunction" });

export function StepIngredients({ ingredients, otherSteps }: StepIngredientsProps) {
  const { base, factor } = useRecipeScale();

  if (ingredients.length === 0) {
    return null;
  }

  return (
    <section aria-label="For this step" className="rounded-3xl bg-card p-5 sm:p-6">
      <h3 className="mbe-1 font-sans text-sm font-semibold tracking-normal text-muted-foreground md:text-base">
        For this step
      </h3>
      <ul>
        {ingredients.map((ingredient) => {
          const others = otherSteps.get(ingredient.id) ?? [];

          return (
            <li
              key={ingredient.id}
              className="border-be border-dashed border-foreground/15 py-2 text-lg leading-snug wrap-anywhere last:border-be-0 last:pbe-0 sm:text-xl"
            >
              <IngredientText ingredient={ingredient} />
              {others.length > 0 && (
                <span className="block text-sm text-muted-foreground">
                  In total, also for step {list.format(others.map(String))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {factor !== 1 && base !== null && (
        <p className="mbs-3 text-sm text-muted-foreground">
          Scaled to {Number((base * factor).toFixed(2))} servings. Amounts written in the step are
          for {base}.
        </p>
      )}
    </section>
  );
}
