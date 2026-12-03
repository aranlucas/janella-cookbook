/**
 * Who may change the library. Everyone can read it and any signed-in member can add to it.
 * A recipe is edited and deleted by the member who shared it, or by an admin. Recipes
 * without a member (saved before accounts existed, or added through MCP) belong to admins.
 */
export type MemberRole = "member" | "admin";

export interface Viewer {
  readonly id: string;
  readonly name: string;
  readonly role: MemberRole;
}

/** The part of a recipe that decides who may change it. */
export interface RecipeOwnership {
  readonly createdById: string | null;
}

export function canManageRecipe(
  viewer: Pick<Viewer, "id" | "role"> | null | undefined,
  recipe: RecipeOwnership,
): boolean {
  if (!viewer) {
    return false;
  }

  return viewer.role === "admin" || recipe.createdById === viewer.id;
}
