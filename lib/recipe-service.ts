import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { ok, err, safeTry, ResultAsync } from "neverthrow";
import { prisma } from "@/lib/prisma";
import { recipeRelations } from "@/lib/recipe-queries";
import { generateUniqueSlug, generateTagSlug } from "@/lib/slug";
import { favoriteRecipeSchema, recipeIdSchema, recipeInputSchema } from "@/lib/validations";
import { canManageRecipe, type RecipeOwnership, type Viewer } from "@/lib/permissions";
import { z } from "zod";
import { generateSearchText, generateEmbedding } from "@/lib/embeddings";
import type { Prisma } from "@prisma/client";
import { AppError, ForbiddenError, thrownValueSchema, toAppError } from "@/lib/errors";
import type { RecipeInput, RecipeWithRelations } from "@/types/recipe";
import { createRecipeSearchProjection } from "@/lib/search-projection";
import { persistRecipeEmbedding } from "@/lib/embedding-index";

/**
 * Recipe writes, each on behalf of an explicit actor. Server Actions resolve the actor from the
 * session (lib/actions.ts); MCP passes its token-authenticated service. Nothing here reads cookies,
 * so a caller can never act as someone it has not authenticated.
 */
export type ActionResult<T = RecipeWithRelations> =
  | { success: true; data: T; slug?: string }
  | {
      success: false;
      error: string;
      code?: "SIGN_IN_REQUIRED" | "FORBIDDEN";
      latest?: RecipeWithRelations;
    };

/** A recipe's author: a signed-in member, or null for the MCP service. */
export type RecipeAuthor = Pick<Viewer, "id"> | null;

export interface FavoriteState {
  readonly recipeId: string;
  readonly isFavorite: boolean;
}

export interface CookState {
  readonly recipeId: string;
  readonly cookCount: number;
}

function trimToNull(value: string | null | undefined) {
  const trimmed = value?.trim();

  return trimmed && trimmed.length > 0 ? trimmed : null;
}

// Updates distinguish omitted (preserve) from submitted; blank submitted text clears.
function trimToNullIfProvided(value: string | null | undefined) {
  return value === undefined ? undefined : trimToNull(value);
}

function zeroToNull(value: number) {
  if (value === 0) {
    return null;
  }

  return value;
}

interface CreateIngredientInput {
  readonly quantity?: string;
  readonly unit?: string;
  readonly name: string;
  readonly notes?: string;
  readonly group?: string;
  readonly sortOrder: number;
}

interface CreateInstructionInput {
  readonly text: string;
  readonly group?: string;
  readonly sortOrder: number;
  readonly duration?: number;
  readonly imageUrl?: string;
}

interface CreateRecipeInDbInput {
  readonly title: string;
  readonly slug: string;
  readonly saveKey?: string;
  readonly description?: string | null;
  readonly prepTime?: number | null;
  readonly cookTime?: number | null;
  readonly totalTime?: number | null;
  readonly servings?: string | null;
  readonly difficulty?: RecipeInput["difficulty"];
  readonly cuisine?: string | null;
  readonly course?: RecipeInput["course"] | null;
  readonly sourceUrl?: string | null;
  readonly sourceType: RecipeInput["sourceType"];
  readonly imageUrl?: string | null;
  readonly notes?: string | null;
  readonly rating?: number | null;
  readonly ingredients: readonly CreateIngredientInput[];
  readonly instructions: readonly CreateInstructionInput[];
  readonly tagNames?: readonly string[];
  readonly createdById: string | null;
}

// Cook counts and favorites are community activity, not recipe content: an edit cannot set them.
const recipeUpdateSchema = recipeInputSchema.partial();

export type RecipeUpdateInput = Readonly<
  Partial<Omit<RecipeInput, "prepTime" | "cookTime" | "totalTime" | "rating">> & {
    prepTime?: number | null;
    cookTime?: number | null;
    totalTime?: number | null;
    rating?: number | null;
  }
>;

function revalidateRecipes(slug?: string) {
  for (const path of ["/", "/categories", "/search"]) {
    revalidatePath(path);
  }

  if (slug) {
    revalidatePath(`/recipe/${slug}`);
    revalidatePath(`/recipe/${slug}/edit`);
  }
}

/**
 * Defer embedding generation to run after the response is sent.
 * Uses Next.js after() so the user gets their recipe immediately
 * while the embedding is generated in the background for search.
 */
const searchProjection = createRecipeSearchProjection<Prisma.TransactionClient>({
  generateSearchText,
  generateEmbedding,
  invalidate: (tx, recipeId, searchText) => tx.$executeRaw`
    UPDATE "Recipe"
    SET "searchText" = ${searchText}, embedding = NULL
    WHERE id = ${recipeId}
  `,
  persistEmbedding: persistRecipeEmbedding,
});

function deferEmbeddingGeneration(recipeId: string, searchText: string) {
  after(searchProjection.embeddingJob(recipeId, searchText));
}

// A slug can lose part or all of a name. Match saved names first, including legacy blank slugs.
async function resolveTags(tx: Prisma.TransactionClient, tags: readonly string[]) {
  const names = new Map<string, string>();

  for (const tag of tags) {
    const name = tag.trim().normalize();

    if (name && !names.has(name.toLowerCase())) {
      names.set(name.toLowerCase(), name);
    }
  }

  if (!names.size) {
    return [];
  }

  const requested = [...names.values()];

  const saved = await tx.tag.findMany({
    where: {
      OR: [
        {
          name: {
            in: requested.flatMap((name) => [name, name.normalize("NFD")]),
            mode: "insensitive",
          },
        },
        { slug: { in: requested.map((name) => generateTagSlug(name)) } },
      ],
    },
  });

  const byName = new Map(saved.map((tag) => [tag.name.normalize().toLowerCase(), tag.id]));
  const taken = new Set(saved.map((tag) => tag.slug));

  return Promise.all(
    [...names].map(([key, name]) => {
      const id = byName.get(key);

      if (id) {
        return Promise.resolve({ id });
      }

      const slug = generateTagSlug(name, taken);
      taken.add(slug);

      return tx.tag.upsert({
        where: { name },
        create: { name, slug },
        update: {},
        select: { id: true },
      });
    }),
  );
}

function createRecipeInDb(data: CreateRecipeInDbInput) {
  return prisma.$transaction(async (tx) => {
    const recipe = await tx.recipe.create({
      data: {
        saveKey: data.saveKey,
        title: data.title,
        slug: data.slug,
        description: trimToNull(data.description),
        prepTime: data.prepTime,
        cookTime: data.cookTime,
        totalTime: data.totalTime,
        servings: trimToNull(data.servings),
        difficulty: data.difficulty ?? "MEDIUM",
        cuisine: trimToNull(data.cuisine),
        course: data.course,
        sourceUrl: trimToNull(data.sourceUrl),
        sourceType: data.sourceType,
        imageUrl: trimToNull(data.imageUrl),
        notes: trimToNull(data.notes),
        rating: data.rating,
        createdById: data.createdById,
        ingredients: {
          create: data.ingredients.map((ingredient) => ({ ...ingredient })),
        },
        instructions: {
          create: data.instructions.map((instruction) => ({ ...instruction })),
        },
        tags: { connect: await resolveTags(tx, data.tagNames ?? []) },
      },
      include: recipeRelations,
    });

    return (await searchProjection.update(tx, recipe)).recipe;
  });
}

// A save key identifies one author's save. Another author's key is never answered with their recipe.
function sameAuthor(recipe: RecipeOwnership, author: RecipeAuthor) {
  return recipe.createdById === (author?.id ?? null);
}

// Persist a reviewed recipe. A retry with the same key returns the same record.
export async function saveRecipe(
  input: RecipeInput,
  saveKey: string | undefined,
  author: RecipeAuthor,
): Promise<ActionResult> {
  const validated = recipeInputSchema.safeParse(input);

  if (!validated.success) {
    return { success: false, error: validated.error.issues[0]?.message || "Invalid recipe" };
  }

  if (saveKey && !z.string().uuid().safeParse(saveKey).success) {
    return { success: false, error: "Invalid save key" };
  }

  const data = validated.data;
  const include = recipeRelations;

  try {
    if (saveKey) {
      const existing = await prisma.recipe.findUnique({ where: { saveKey }, include });

      if (existing) {
        return sameAuthor(existing, author)
          ? { success: true, data: existing, slug: existing.slug }
          : { success: false, error: "Invalid save key" };
      }
    }

    const slugResult = await generateUniqueSlug(data.title);

    if (slugResult.isErr()) {
      return { success: false, error: slugResult.error.message };
    }

    const totalTime = data.totalTime ?? ((data.prepTime ?? 0) + (data.cookTime ?? 0) || undefined);

    const recipe = await createRecipeInDb({
      ...data,
      slug: slugResult.value,
      saveKey,
      createdById: author?.id ?? null,
      totalTime,
      tagNames: data.tags,
      ingredients: data.ingredients.map((ingredient, sortOrder) => ({ ...ingredient, sortOrder })),
      instructions: data.instructions.map((instruction, sortOrder) => ({
        ...instruction,
        sortOrder,
      })),
    });

    deferEmbeddingGeneration(recipe.id, recipe.searchText);
    revalidateRecipes(recipe.slug);

    return { success: true, data: recipe, slug: recipe.slug };
  } catch (error) {
    if (saveKey) {
      try {
        const existing = await prisma.recipe.findUnique({ where: { saveKey }, include });

        if (existing && sameAuthor(existing, author)) {
          return { success: true, data: existing, slug: existing.slug };
        }
      } catch {
        /* Keep the original failure. */
      }
    }

    console.error("Recipe save failed:", error);

    return {
      success: false,
      error: "Could not save the recipe. Your draft is still here; please retry.",
    };
  }
}

const NOT_YOUR_RECIPE = "Only the cook who shared this recipe can change it.";

export async function updateRecipeAs(
  viewer: Viewer,
  id: string,
  input: RecipeUpdateInput,
  expectedUpdatedAt?: string,
): Promise<ActionResult> {
  const validated = recipeUpdateSchema.safeParse(input);

  if (!validated.success) {
    return { success: false, error: validated.error.issues[0]?.message || "Invalid recipe" };
  }

  input = validated.data;

  const actionResult = await safeTry(async function* () {
    const existing = yield* ResultAsync.fromPromise(
      prisma.recipe.findUnique({ where: { id } }),
      (error) => toAppError(thrownValueSchema.parse(error)),
    )
      .andThen((found) =>
        found ? ok(found) : err(new AppError("Recipe not found", "RECIPE_NOT_FOUND", 404)),
      )
      .andThen((found) =>
        canManageRecipe(viewer, found) ? ok(found) : err(new ForbiddenError(NOT_YOUR_RECIPE)),
      )
      .safeUnwrap();

    let slug = existing.slug;

    if (input.title && input.title !== existing.title) {
      slug = yield* generateUniqueSlug(input.title, id).safeUnwrap();
    }

    // Preserve an explicit total when timing fields are untouched. A derived
    // total is persisted before generating the canonical search projection.
    let totalTime: number | null | undefined;

    if (input.totalTime !== undefined) {
      totalTime = input.totalTime;
    } else if (input.prepTime !== undefined || input.cookTime !== undefined) {
      totalTime = zeroToNull(
        (input.prepTime !== undefined ? (input.prepTime ?? 0) : (existing.prepTime ?? 0)) +
          (input.cookTime !== undefined ? (input.cookTime ?? 0) : (existing.cookTime ?? 0)),
      );
    }

    const updateData: Prisma.RecipeUpdateInput = {
      title: input.title,
      slug,
      description: trimToNullIfProvided(input.description),
      prepTime: input.prepTime,
      cookTime: input.cookTime,
      totalTime,
      servings: trimToNullIfProvided(input.servings),
      difficulty: input.difficulty,
      cuisine: trimToNullIfProvided(input.cuisine),
      course: input.course,
      sourceUrl: trimToNullIfProvided(input.sourceUrl),
      imageUrl: trimToNullIfProvided(input.imageUrl),
      notes: trimToNullIfProvided(input.notes),
      rating: input.rating,
    };

    // Perform the update atomically so a failed nested write cannot leave
    // the recipe without its previous ingredients or instructions.
    const outcome = yield* ResultAsync.fromPromise(
      prisma.$transaction(async (tx) => {
        if (expectedUpdatedAt) {
          const locked = await tx.recipe.updateMany({
            where: { id, updatedAt: new Date(expectedUpdatedAt) },
            data: { updatedAt: new Date() },
          });

          if (!locked.count) {
            const latest = await tx.recipe.findUnique({
              where: { id },
              include: recipeRelations,
              omit: { saveKey: true },
            });

            if (!latest) {
              throw new AppError("Recipe not found", "RECIPE_NOT_FOUND", 404);
            }

            return { latest };
          }
        }

        const tagConnections = input.tags ? await resolveTags(tx, input.tags) : [];

        if (input.ingredients) {
          await tx.ingredient.deleteMany({ where: { recipeId: id } });
        }

        if (input.instructions) {
          await tx.instruction.deleteMany({ where: { recipeId: id } });
        }

        const updated = await tx.recipe.update({
          where: { id },
          data: {
            ...updateData,
            ...(input.ingredients && {
              ingredients: {
                create: input.ingredients.map((ing, index) => ({
                  quantity: ing.quantity,
                  unit: ing.unit,
                  name: ing.name,
                  notes: ing.notes,
                  group: ing.group,
                  sortOrder: ing.sortOrder ?? index,
                })),
              },
            }),
            ...(input.instructions && {
              instructions: {
                create: input.instructions.map((inst, index) => ({
                  text: inst.text,
                  group: inst.group,
                  sortOrder: inst.sortOrder ?? index,
                  duration: inst.duration,
                  imageUrl: inst.imageUrl,
                })),
              },
            }),
            ...(input.tags && {
              tags: {
                set: tagConnections,
              },
            }),
          },
          include: recipeRelations,
        });

        return searchProjection.update(tx, updated);
      }),
      (error) => toAppError(thrownValueSchema.parse(error)),
    ).safeUnwrap();

    if ("latest" in outcome) {
      return ok<ActionResult>({
        success: false,
        error: "This recipe changed while you were editing. Your changes haven’t been saved.",
        latest: outcome.latest,
      });
    }

    const { recipe, searchTextChanged } = outcome;

    if (searchTextChanged) {
      deferEmbeddingGeneration(id, recipe.searchText);
    }

    revalidateRecipes(existing.slug);
    revalidateRecipes(slug);

    return ok<ActionResult>({ success: true, data: recipe, slug });
  }).match(
    (result) => result,
    (error) => {
      console.error("Error updating recipe:", error);

      return {
        success: false as const,
        error: error.message,
        ...(error instanceof ForbiddenError && { code: "FORBIDDEN" as const }),
      };
    },
  );

  return actionResult;
}

// Favorites are private to each member; nothing shared changes, so no page is invalidated.
export async function setFavorite(
  viewer: Viewer,
  id: string,
  isFavorite: boolean,
): Promise<ActionResult<FavoriteState>> {
  const input = favoriteRecipeSchema.safeParse({ id, isFavorite });

  if (!input.success) {
    return { success: false, error: input.error.issues[0]?.message ?? "Invalid favorite" };
  }

  const key = { userId: viewer.id, recipeId: input.data.id };

  try {
    if (input.data.isFavorite) {
      const recipe = await prisma.recipe.findUnique({
        where: { id: key.recipeId },
        select: { id: true },
      });

      if (!recipe) {
        return { success: false, error: "Recipe not found" };
      }

      await prisma.favorite.upsert({ where: { userId_recipeId: key }, create: key, update: {} });
    } else {
      await prisma.favorite.deleteMany({ where: key });
    }

    return { success: true, data: { recipeId: key.recipeId, isFavorite: input.data.isFavorite } };
  } catch (error) {
    console.error("Error saving favorite:", error);

    return { success: false, error: toAppError(thrownValueSchema.parse(error)).message };
  }
}

// The cook count is the library's shared tally. Any member can add to it.
export async function recordCook(id: string): Promise<ActionResult<CookState>> {
  const recipeId = recipeIdSchema.safeParse(id);

  if (!recipeId.success) {
    return { success: false, error: "Recipe ID is required" };
  }

  const actionResult = await ResultAsync.fromPromise(
    prisma.recipe.update({
      where: { id: recipeId.data },
      data: {
        cookCount: { increment: 1 },
        lastCooked: new Date(),
      },
      select: { id: true, slug: true, cookCount: true },
    }),
    (error) => toAppError(thrownValueSchema.parse(error)),
  )
    .map((recipe) => {
      revalidateRecipes(recipe.slug);

      return recipe;
    })
    .match(
      (recipe) => ({
        success: true as const,
        data: { recipeId: recipe.id, cookCount: recipe.cookCount },
      }),
      (error) => {
        console.error("Error marking as cooked:", error);

        return { success: false as const, error: error.message };
      },
    );

  return actionResult;
}

export async function deleteRecipeAs(viewer: Viewer, id: string): Promise<ActionResult<null>> {
  const actionResult = await ResultAsync.fromPromise(
    prisma.recipe.findUnique({ where: { id } }),
    (error) => toAppError(thrownValueSchema.parse(error)),
  )
    .andThen((existing) =>
      existing ? ok(existing) : err(new AppError("Recipe not found", "RECIPE_NOT_FOUND", 404)),
    )
    .andThen((existing) =>
      canManageRecipe(viewer, existing) ? ok(existing) : err(new ForbiddenError(NOT_YOUR_RECIPE)),
    )
    .andThen((existing) =>
      ResultAsync.fromPromise(prisma.recipe.delete({ where: { id } }), (error) =>
        toAppError(thrownValueSchema.parse(error)),
      ).map(() => existing),
    )
    .match(
      (existing) => {
        revalidateRecipes(existing.slug);

        return { success: true as const, data: null };
      },
      (error) => {
        console.error("Error deleting recipe:", error);

        return {
          success: false as const,
          error: error.message,
          ...(error instanceof ForbiddenError && { code: "FORBIDDEN" as const }),
        };
      },
    );

  return actionResult;
}
