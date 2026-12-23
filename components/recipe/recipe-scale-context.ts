"use client";

import { createContext, useContext } from "react";

export interface RecipeScale {
  /** Multiply every amount by this. 1 shows the recipe as written. */
  readonly factor: number;
  /** The servings the recipe is written for, or null when it does not say. */
  readonly base: number | null;
  /** What the cook typed, which can be blank or invalid while editing. */
  readonly servings: string;
  readonly setServings: (servings: string) => void;
}

// Without a provider, amounts are shown as written.
export const RecipeScaleContext = createContext<RecipeScale>({
  factor: 1,
  base: null,
  servings: "",
  setServings: () => {},
});

export function useRecipeScale(): RecipeScale {
  return useContext(RecipeScaleContext);
}
