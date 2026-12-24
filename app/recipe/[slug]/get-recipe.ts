import { cache } from "react";
import { getRecipeBySlug, readRecipes } from "@/lib/recipe-queries";
import type { RecipeWithRelations } from "@/types/recipe";

// Share one read between metadata and page rendering. Null means the recipe does not exist. A failed
// read throws, because the recipe page is cached and would keep answering "not found".
export const getRecipe = cache(function getRecipe(
  slug: string,
): Promise<RecipeWithRelations | null> {
  return readRecipes(() => getRecipeBySlug(slug));
});
