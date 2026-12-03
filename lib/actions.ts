"use server";

import { prisma } from "@/lib/prisma";
import { getViewer } from "@/lib/session";
import {
  deleteRecipeAs,
  recordCook,
  saveRecipe,
  setFavorite,
  updateRecipeAs,
  type ActionResult,
  type CookState,
  type FavoriteState,
  type RecipeUpdateInput,
} from "@/lib/recipe-service";
import type { RecipeInput } from "@/types/recipe";

/**
 * Every export here is a public endpoint. Each one resolves the member from the session itself
 * and never accepts one as an argument; the writes live in lib/recipe-service.ts.
 */
function signInRequired(action: string) {
  return {
    success: false as const,
    error: `Sign in to ${action}. Your work on this page is kept.`,
    code: "SIGN_IN_REQUIRED" as const,
  };
}

export async function createRecipe(input: RecipeInput, saveKey?: string): Promise<ActionResult> {
  const viewer = await getViewer();

  return viewer ? saveRecipe(input, saveKey, viewer) : signInRequired("share a recipe");
}

export async function updateRecipe(
  id: string,
  input: RecipeUpdateInput,
  expectedUpdatedAt?: string,
): Promise<ActionResult> {
  const viewer = await getViewer();

  return viewer
    ? updateRecipeAs(viewer, id, input, expectedUpdatedAt)
    : signInRequired("edit this recipe");
}

export async function deleteRecipe(id: string): Promise<ActionResult<null>> {
  const viewer = await getViewer();

  return viewer ? deleteRecipeAs(viewer, id) : signInRequired("delete this recipe");
}

export async function toggleFavorite(
  id: string,
  isFavorite: boolean,
): Promise<ActionResult<FavoriteState>> {
  const viewer = await getViewer();

  return viewer ? setFavorite(viewer, id, isFavorite) : signInRequired("keep favorites");
}

export async function markAsCooked(id: string): Promise<ActionResult<CookState>> {
  const viewer = await getViewer();

  return viewer ? recordCook(id) : signInRequired("record a cook");
}

/** The signed-in member's favorite recipe IDs, for hearts on cached pages. Empty for visitors. */
export async function getMyFavoriteIds(): Promise<readonly string[]> {
  const viewer = await getViewer();

  if (!viewer) {
    return [];
  }

  try {
    const favorites = await prisma.favorite.findMany({
      where: { userId: viewer.id },
      select: { recipeId: true },
    });

    return favorites.map((favorite) => favorite.recipeId);
  } catch (error) {
    console.error("Error loading favorites:", error);

    return [];
  }
}
