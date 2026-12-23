import type { Prisma } from "@prisma/client";
import {
  DatabaseError,
  DatabaseUnavailableError,
  isTransientDatabaseError,
  thrownValueSchema,
} from "@/lib/errors";
import { prisma, withDatabaseRetry } from "@/lib/prisma";
import type { RecipeListInput } from "@/lib/validations";
import type { RecipeWithRelations } from "@/types/recipe";

export const recipeRelations = {
  ingredients: { orderBy: { sortOrder: "asc" } },
  instructions: { orderBy: { sortOrder: "asc" } },
  tags: true,
  images: true,
  // Public byline only. Never widen this: the object reaches client props and REST responses.
  createdBy: { select: { id: true, name: true } },
} as const satisfies Prisma.RecipeInclude;

// RecipeGrid is a client component. Passing the full row would serialize every step and ingredient.
export const recipeCardSelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  totalTime: true,
  cuisine: true,
  difficulty: true,
  imageUrl: true,
  createdBy: { select: { name: true } },
} satisfies Prisma.RecipeSelect;

export type RecipeCardData = Prisma.RecipeGetPayload<{ select: typeof recipeCardSelect }>;

const recipeSummarySelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  totalTime: true,
  servings: true,
  cuisine: true,
  course: true,
  difficulty: true,
  rating: true,
  tags: { select: { name: true, slug: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.RecipeSelect;

export type RecipeSummary = Prisma.RecipeGetPayload<{ select: typeof recipeSummarySelect }>;

type RecipeOrderBy = Readonly<Prisma.RecipeOrderByWithRelationInput>;

export type RecipeListOptions = Readonly<Partial<RecipeListInput>> & {
  readonly orderBy?: RecipeOrderBy | readonly RecipeOrderBy[];
  /** Member ID: only recipes this member has favorited. */
  readonly favoritedBy?: string;
  /** Member ID: only recipes this member shared. */
  readonly createdById?: string;
};

function isOrderByList(
  value: RecipeOrderBy | readonly RecipeOrderBy[] | undefined,
): value is readonly RecipeOrderBy[] {
  return Array.isArray(value);
}

export interface RecipeList<T> {
  readonly recipes: readonly T[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly hasMore: boolean;
}

/** Retry a recipe read while the database wakes up, and report a lasting failure as a list error. */
export async function readRecipes<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await withDatabaseRetry(read);
  } catch (error) {
    if (isTransientDatabaseError(thrownValueSchema.parse(error))) {
      throw new DatabaseUnavailableError();
    }

    throw new DatabaseError("recipe list", "Could not load recipes");
  }
}

// Retry each read independently. A failed count must not replay a page or a search model call.
export function readRecipePage<T>(where: Prisma.RecipeWhereInput, readPage: () => Promise<T>) {
  return Promise.all([readRecipes(readPage), readRecipes(() => prisma.recipe.count({ where }))]);
}

// The app and MCP use identical filters and pagination, with different projections.
export function listRecipes(
  options: Readonly<RecipeListOptions>,
  view: "card",
): Promise<RecipeList<RecipeCardData>>;
export function listRecipes(
  options: Readonly<RecipeListOptions>,
  view: "summary",
): Promise<RecipeList<RecipeSummary>>;
export function listRecipes(
  options?: Readonly<RecipeListOptions>,
): Promise<RecipeList<RecipeWithRelations>>;
export async function listRecipes(
  options: Readonly<RecipeListOptions> = {},
  view?: "summary" | "card",
): Promise<RecipeList<RecipeSummary | RecipeWithRelations | RecipeCardData>> {
  const { limit = 20, offset = 0 } = options;
  const where: Prisma.RecipeWhereInput = {};

  if (options.query) {
    where.OR = ["title", "description", "searchText"].map((field) => ({
      [field]: { contains: options.query, mode: "insensitive" },
    }));
  }

  if (options.cuisine) {
    where.cuisine = { equals: options.cuisine, mode: "insensitive" };
  }

  if (options.course) {
    where.course = options.course;
  }

  if (options.difficulty) {
    where.difficulty = options.difficulty;
  }

  if (options.tag) {
    where.tags = { some: { slug: options.tag } };
  }

  if (options.favoritedBy) {
    where.favoritedBy = { some: { userId: options.favoritedBy } };
  }

  if (options.createdById) {
    where.createdById = options.createdById;
  }

  if (options.maxTime !== undefined) {
    where.totalTime = { lte: options.maxTime };
  }

  const orderBy: Prisma.RecipeOrderByWithRelationInput | Prisma.RecipeOrderByWithRelationInput[] =
    options.orderBy === undefined
      ? [{ createdAt: "desc" as const }, { id: "desc" as const }]
      : isOrderByList(options.orderBy)
        ? options.orderBy.map((item) => ({ ...item }))
        : { ...options.orderBy };

  const query = {
    where,
    take: limit,
    skip: offset,
    orderBy,
  };

  function readPage(): Promise<RecipeCardData[] | RecipeSummary[] | RecipeWithRelations[]> {
    if (view === "card") {
      return prisma.recipe.findMany({ ...query, select: recipeCardSelect });
    }

    if (view === "summary") {
      return prisma.recipe.findMany({ ...query, select: recipeSummarySelect });
    }

    return prisma.recipe.findMany({ ...query, include: recipeRelations, omit: { saveKey: true } });
  }

  const [recipes, total] = await readRecipePage(where, readPage);

  return { recipes, total, limit, offset, hasMore: offset + recipes.length < total };
}

export function getRecipeBySlug(slug: string) {
  return prisma.recipe.findUnique({
    where: { slug },
    include: recipeRelations,
    omit: { saveKey: true },
  });
}
