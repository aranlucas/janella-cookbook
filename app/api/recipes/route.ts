import type { NextRequest } from "next/server";
import { z } from "zod";
import { ResultAsync } from "neverthrow";
import { listRecipes } from "@/lib/recipe-queries";
import { apiPaginated, apiError, apiValidationError } from "@/lib/api-response";
import { SignInRequiredError, thrownValueSchema, toAppError } from "@/lib/errors";
import { getViewer } from "@/lib/session";
import { RECIPE_SORT_FIELDS, recipeListSchema } from "@/lib/validations";

const recipesQuerySchema = recipeListSchema.extend({
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
  sort: z.enum(RECIPE_SORT_FIELDS).default("createdAt"),
  order: z.enum(["asc", "desc"] as const).default("desc"),
  favorite: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  maxTime: z.coerce.number().positive().optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const parsed = recipesQuerySchema.safeParse(Object.fromEntries(searchParams));

  if (!parsed.success) {
    return apiValidationError("Invalid query parameters", parsed.error.flatten().fieldErrors);
  }

  const { limit, offset, sort, order, cuisine, course, difficulty, tag, favorite, maxTime } =
    parsed.data;

  // Favorites belong to a member, so this filter needs to know who is asking.
  const viewer = favorite ? await getViewer(request.headers) : null;

  if (favorite && !viewer) {
    return apiError(new SignInRequiredError("Sign in to list your favorites."));
  }

  return ResultAsync.fromPromise(
    listRecipes({
      query: parsed.data.query,
      cuisine,
      course,
      difficulty,
      tag,
      favoritedBy: viewer?.id,
      maxTime,
      limit,
      offset,
      // The id keeps recipes with equal values in one place across pages.
      orderBy: [{ [sort]: order }, { id: "asc" }],
    }),
    (error) => toAppError(thrownValueSchema.parse(error)),
  ).match(
    ({ recipes, total }) => apiPaginated(recipes, { total, limit, offset }),
    (error) => apiError(thrownValueSchema.parse(error)),
  );
}
