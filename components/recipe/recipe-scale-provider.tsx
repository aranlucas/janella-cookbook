"use client";

import { useMemo, useState } from "react";
import { RecipeScaleContext, type RecipeScale } from "./recipe-scale-context";
import { readServings } from "@/lib/scale-recipe";

const MAX_SERVINGS = 1000;

interface RecipeScaleProviderProps {
  readonly servings: string | null;
  readonly children: React.ReactNode;
}

/** Shares the chosen servings between the yield, the ingredients and the shopping list button. */
export function RecipeScaleProvider({ servings: written, children }: RecipeScaleProviderProps) {
  const base = readServings(written);
  const [servings, setServings] = useState(base === null ? "" : String(base));

  const value = useMemo<RecipeScale>(() => {
    const target = Number(servings);
    const valid = base !== null && target > 0 && target <= MAX_SERVINGS;

    return { factor: valid ? target / base : 1, base, servings, setServings };
  }, [base, servings]);

  return <RecipeScaleContext.Provider value={value}>{children}</RecipeScaleContext.Provider>;
}
