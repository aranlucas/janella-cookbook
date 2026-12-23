import { cache } from "react";
import { getRecipeBySlug } from "@/lib/recipe-queries";
import type { RecipeWithRelations } from "@/types/recipe";

// Share one read between metadata and page rendering within this request only.
export const getRecipe = cache(async function getRecipe(
  slug: string,
): Promise<RecipeWithRelations | null> {
  try {
    return await getRecipeBySlug(slug);
  } catch (error) {
    console.error("Error fetching recipe:", error);

    return null;
  }
});
