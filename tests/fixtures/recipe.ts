import type { Prisma } from "@prisma/client";
import type { recipeRelations } from "@/lib/recipe-queries";

export type RecipeFixture = Prisma.RecipeGetPayload<{ include: typeof recipeRelations }>;

/** A signed-in member, as lib/session.ts hands one to the recipe service. */
export const cook = { id: "cook", name: "Ana", role: "member" } as const;

export function makeRecipe(overrides: Partial<RecipeFixture> = {}): RecipeFixture {
  return {
    id: "recipe",
    title: "Soup",
    slug: "soup",
    saveKey: null,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    description: null,
    prepTime: 10,
    cookTime: 20,
    totalTime: 30,
    servings: null,
    difficulty: "MEDIUM",
    cuisine: null,
    course: null,
    sourceUrl: null,
    sourceType: "MANUAL",
    imageUrl: null,
    searchText: "Soup intermediate",
    notes: null,
    rating: null,
    cookCount: 0,
    lastCooked: null,
    createdById: cook.id,
    createdBy: { id: cook.id, name: cook.name },
    ingredients: [],
    instructions: [],
    tags: [],
    images: [],
    ...overrides,
  };
}
