"use client";

import { scaleQuantity } from "@/lib/scale-recipe";
import type { Ingredient } from "@/types/recipe";
import { useRecipeScale } from "./recipe-scale-context";

interface IngredientTextProps {
  readonly ingredient: Pick<Ingredient, "quantity" | "unit" | "name" | "notes">;
}

/** One ingredient with its amount at the servings the cook chose. */
export function IngredientText({ ingredient }: IngredientTextProps) {
  const { factor } = useRecipeScale();

  return (
    <>
      {ingredient.quantity && (
        <span className="font-semibold">{scaleQuantity(ingredient.quantity, factor)} </span>
      )}
      {ingredient.unit && <span className="font-semibold">{ingredient.unit} </span>}
      <span>{ingredient.name}</span>
      {ingredient.notes && <span className="text-muted-foreground">, {ingredient.notes}</span>}
    </>
  );
}
