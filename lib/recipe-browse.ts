import { DatabaseError, DatabaseUnavailableError } from "@/lib/errors";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { listRecipes, type RecipeCardData } from "@/lib/recipe-queries";
import { hybridSearch } from "@/lib/search";
import {
  recipeCategorySchema,
  recipeListSchema,
  type RecipeCategoryFilter,
} from "@/lib/validations";
import type { RecipeWithRelations } from "@/types/recipe";

export const RECIPES_PER_PAGE = 20;

// Accept a single decimal page only when it produces a valid recipe-list offset.
export const recipePageSchema = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .refine((page) => recipeListSchema.shape.offset.safeParse((page - 1) * RECIPES_PER_PAGE).success)
  .catch(1);

export const SORT_OPTIONS = [
  { value: "recent", label: "Recently Updated" },
  { value: "newest", label: "Newest" },
  { value: "title", label: "A-Z" },
  { value: "quick", label: "Quickest" },
  { value: "popular", label: "Most Cooked" },
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number]["value"];

export function isSortOption(value?: string): value is SortOption {
  return Boolean(SORT_OPTIONS.find((option) => option.value === value));
}

export interface RecipeBrowseRequest {
  readonly query?: string;
  readonly category?: string;
  readonly page: number;
  readonly sort: SortOption;
}

export interface RecipeBrowseResult {
  readonly recipes: readonly RecipeCardData[];
  readonly total: number;
}

const orderBySort: Readonly<
  Record<
    SortOption,
    Prisma.RecipeOrderByWithRelationInput | Prisma.RecipeOrderByWithRelationInput[]
  >
> = {
  recent: { updatedAt: "desc" },
  newest: { createdAt: "desc" },
  title: { title: "asc" },
  quick: { totalTime: "asc" },
  popular: [{ cookCount: "desc" }, { updatedAt: "desc" }],
};

function sortRecipesInMemory(
  recipes: readonly RecipeWithRelations[],
  sort: SortOption,
): RecipeWithRelations[] {
  return recipes.toSorted((a, b) => {
    switch (sort) {
      case "recent":
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      case "newest":
        return b.createdAt.getTime() - a.createdAt.getTime();
      case "quick":
        return (a.totalTime ?? Number.MAX_SAFE_INTEGER) - (b.totalTime ?? Number.MAX_SAFE_INTEGER);
      case "popular":
        if (a.cookCount === b.cookCount) {
          return b.updatedAt.getTime() - a.updatedAt.getTime();
        }

        return b.cookCount - a.cookCount;

      case "title": {
        return a.title.localeCompare(b.title);
      }

      default:
        return a.title.localeCompare(b.title);
    }
  });
}

// Hybrid search ranks full recipes. Keep only fields that can appear on the card.
function searchCard(recipe: RecipeWithRelations): RecipeCardData {
  const { id, slug, title, description, totalTime, cuisine, difficulty, imageUrl, createdBy } =
    recipe;

  return {
    id,
    slug,
    title,
    description,
    totalTime,
    cuisine,
    difficulty,
    imageUrl,
    createdBy: createdBy ? { name: createdBy.name } : null,
  };
}

// Free-text queries use hybrid relevance search; category links are structured
// course/cuisine filters so results and counts match the category index.
export async function browseRecipes({
  query,
  category,
  page,
  sort,
}: Readonly<RecipeBrowseRequest>): Promise<RecipeBrowseResult> {
  const offset = (page - 1) * RECIPES_PER_PAGE;

  if (query) {
    const searchResult = await hybridSearch(query, {}, RECIPES_PER_PAGE, offset);

    if (searchResult.isErr()) {
      throw searchResult.error;
    }

    return {
      recipes: sortRecipesInMemory(
        searchResult.value.results.map((r) => r.recipe),
        sort,
      ).map(searchCard),
      total: searchResult.value.total,
    };
  }

  let categoryFilter: RecipeCategoryFilter | undefined;

  if (category) {
    const parsed = recipeCategorySchema.safeParse(category);

    if (!parsed.success) {
      return { recipes: [], total: 0 };
    }

    categoryFilter = parsed.data;
  }

  return listRecipes(
    {
      ...categoryFilter,
      orderBy: orderBySort[sort],
      limit: RECIPES_PER_PAGE,
      offset,
    },
    "card",
  );
}

// Keep navigation usable on a failed list read. Other failures still reach the route boundary.
export async function loadRecipeList<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof DatabaseError || error instanceof DatabaseUnavailableError) {
      console.error("Recipe list unavailable", error.code);

      return null;
    }

    throw error;
  }
}
