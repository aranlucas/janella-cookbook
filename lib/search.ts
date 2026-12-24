import { ResultAsync } from "neverthrow";
import { prisma } from "./prisma";
import { readRecipePage, readRecipes, recipeRelations } from "./recipe-queries";
import { enhanceSearchQuery, embeddingSpace, embeddingDimensions } from "./embeddings";
import { embedSearchQuery } from "./query-embedding";
import {
  ExternalApiError,
  DatabaseError,
  thrownValueSchema,
  toAppError,
  type AppError,
} from "./errors";
import type { SearchFilters, SearchResult, RecipeWithRelations } from "@/types/recipe";
import { Prisma } from "@prisma/client";

type SearchOutput = { results: SearchResult[]; total: number };

interface SemanticSearchRow {
  id: string;
  similarity: number;
  total: bigint;
}

interface CountResult {
  count: bigint;
}

type CountResultRows = [CountResult];

interface EmbeddingAvailability {
  readonly available: boolean;
}

type AvailabilityRows = [EmbeddingAvailability];

interface RankedRecipe {
  readonly id: string;
}

interface ScoredRecipe extends RankedRecipe {
  readonly score: number;
}

// The id breaks ties, so a recipe never moves between two pages of the same search.
const keywordOrder = [
  { updatedAt: "desc" },
  { id: "asc" },
] satisfies Prisma.RecipeOrderByWithRelationInput[];

function buildFilterConditions(filters: SearchFilters): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`e.space = ${embeddingSpace}`,
    Prisma.sql`e."searchText" = r."searchText"`,
  ];

  if (filters.cuisine && filters.cuisine.length > 0) {
    // Prisma binds each name as a value, including accents and punctuation.
    conditions.push(Prisma.sql`r.cuisine IN (${Prisma.join(filters.cuisine)})`);
  }

  if (filters.course && filters.course.length > 0) {
    conditions.push(Prisma.sql`r.course::text IN (${Prisma.join(filters.course)})`);
  }

  if (filters.difficulty && filters.difficulty.length > 0) {
    conditions.push(Prisma.sql`r.difficulty::text IN (${Prisma.join(filters.difficulty)})`);
  }

  if (filters.maxTime !== undefined && filters.maxTime > 0) {
    const maxTime = Math.floor(Math.abs(filters.maxTime));
    conditions.push(Prisma.sql`r."totalTime" <= ${maxTime}`);
  }

  if (filters.favoritedBy) {
    conditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "Favorite" f WHERE f."recipeId" = r.id AND f."userId" = ${filters.favoritedBy})`,
    );
  }

  return conditions;
}

export function semanticSearch(
  query: string,
  filters: SearchFilters = {},
  limit = 20,
  offset = 0,
): ResultAsync<SearchOutput, AppError> {
  const enhancedQuery = enhanceSearchQuery(query);

  return embedSearchQuery(enhancedQuery)
    .mapErr(
      (error) =>
        new ExternalApiError(
          "ZeroRouter",
          "Failed to generate embedding for search query",
          thrownValueSchema.parse(error),
        ),
    )
    .andThen((queryEmbedding) =>
      ResultAsync.fromPromise(
        semanticSearchWithEmbedding(queryEmbedding, query, filters, limit, offset),
        (error) =>
          error instanceof DatabaseError ? error : toAppError(thrownValueSchema.parse(error)),
      ),
    );
}

// Measured on production recipes with bge-m3: unrelated queries peak at 0.42, food queries at 0.51 to 0.63.
const MIN_SIMILARITY = 0.48;

function semanticMatches(queryEmbedding: readonly number[], filters: SearchFilters): Prisma.Sql {
  const embeddingString = `[${queryEmbedding.join(",")}]`;

  // CASE prevents evaluating distance for another family, even if the planner reorders filters.
  const similarityExpression = Prisma.sql`CASE
    WHEN e.space = ${embeddingSpace} AND vector_dims(e.embedding) = ${embeddingDimensions}
    THEN 1 - (e.embedding <=> ${embeddingString}::vector)
    ELSE NULL
  END`;

  return Prisma.sql`
    SELECT * FROM (
      SELECT r.id, ${similarityExpression} AS similarity
      FROM "Recipe" r
      JOIN "RecipeEmbedding" e ON e."recipeId" = r.id
      WHERE ${Prisma.join(buildFilterConditions(filters), " AND ")}
    ) AS candidates
    WHERE similarity > ${MIN_SIMILARITY}
  `;
}

async function semanticSearchWithEmbedding(
  queryEmbedding: readonly number[],
  query: string,
  filters: SearchFilters,
  limit: number,
  offset: number,
): Promise<SearchOutput> {
  const matches = semanticMatches(queryEmbedding, filters);

  let results: SemanticSearchRow[];

  try {
    results = await prisma.$queryRaw`
      SELECT id, similarity, COUNT(*) OVER () AS total
      FROM (${matches}) AS matches
      ORDER BY similarity DESC, id
      LIMIT ${limit}
      OFFSET ${offset}
    `;
  } catch (error) {
    throw new DatabaseError("semantic search", String(error));
  }

  let total = Number(results[0]?.total ?? 0);

  // An empty page beyond the last match has no row to carry the window count.
  if (!results.length && (offset > 0 || limit === 0)) {
    try {
      const [row] = await prisma.$queryRaw<CountResultRows>`
        SELECT COUNT(*) AS count FROM (${matches}) AS matches
      `;

      total = Number(row.count);
    } catch (error) {
      throw new DatabaseError("count query", String(error));
    }
  }

  return {
    results: await loadResults(
      results.map(({ id, similarity }) => ({ id, score: similarity })),
      query,
    ),
    total,
  };
}

/** Load the recipes on one page of a ranking, in ranked order. */
async function loadResults(page: readonly ScoredRecipe[], query: string): Promise<SearchResult[]> {
  if (!page.length) {
    return [];
  }

  const recipes = await readRecipes(() =>
    prisma.recipe.findMany({
      where: { id: { in: page.map(({ id }) => id) } },
      include: recipeRelations,
      omit: { saveKey: true },
    }),
  );

  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));

  return page.flatMap(({ id, score }) => {
    const recipe = recipesById.get(id);

    return recipe ? [{ recipe, score, highlights: generateHighlights(recipe, query) }] : [];
  });
}

export function keywordSearch(
  query: string,
  filters: SearchFilters = {},
  limit = 20,
  offset = 0,
): ResultAsync<SearchOutput, AppError> {
  return ResultAsync.fromPromise(keywordSearchImpl(query, filters, limit, offset), (error) =>
    error instanceof DatabaseError ? error : toAppError(thrownValueSchema.parse(error)),
  );
}

function keywordMatches(query: string, filters: SearchFilters): Prisma.RecipeWhereInput {
  const searchTerms = query.toLowerCase().split(/\s+/).filter(Boolean);

  const filterConditions: Prisma.RecipeWhereInput[] = [
    ...(filters.cuisine?.length ? [{ cuisine: { in: [...filters.cuisine] } }] : []),
    ...(filters.course?.length ? [{ course: { in: [...filters.course] } }] : []),
    ...(filters.difficulty?.length ? [{ difficulty: { in: [...filters.difficulty] } }] : []),
    ...(filters.maxTime ? [{ totalTime: { lte: filters.maxTime } }] : []),
    ...(filters.favoritedBy ? [{ favoritedBy: { some: { userId: filters.favoritedBy } } }] : []),
  ];

  return searchTerms.length === 0
    ? filterConditions.length > 0
      ? { AND: filterConditions }
      : {}
    : {
        AND: [
          {
            AND: searchTerms.map((term) => ({
              OR: [
                {
                  title: { contains: term, mode: "insensitive" as const },
                },
                {
                  description: {
                    contains: term,
                    mode: "insensitive" as const,
                  },
                },
                {
                  searchText: {
                    contains: term,
                    mode: "insensitive" as const,
                  },
                },
              ],
            })),
          },
          ...filterConditions,
        ],
      };
}

async function keywordSearchImpl(
  query: string,
  filters: SearchFilters,
  limit: number,
  offset: number,
): Promise<SearchOutput> {
  const where = keywordMatches(query, filters);

  const [recipes, total] = await readRecipePage(where, () =>
    prisma.recipe.findMany({
      where,
      include: recipeRelations,
      omit: { saveKey: true },
      take: limit,
      skip: offset,
      orderBy: keywordOrder,
    }),
  );

  const results: SearchResult[] = recipes.map((recipe) => {
    return {
      recipe,
      score: 0.5, // Default score for keyword matches
      highlights: generateHighlights(recipe, query),
    };
  });

  return { results, total };
}

export function hybridSearch(
  query: string,
  filters: SearchFilters = {},
  limit = 20,
  offset = 0,
): ResultAsync<SearchOutput, AppError> {
  if (!query || query.trim().length === 0) {
    return keywordSearch(query, filters, limit, offset);
  }

  return ResultAsync.fromPromise(hybridSearchImpl(query, filters, limit, offset), (error) =>
    toAppError(thrownValueSchema.parse(error)),
  );
}

async function hybridSearchImpl(
  query: string,
  filters: SearchFilters,
  limit: number,
  offset: number,
): Promise<SearchOutput> {
  // Before backfill or after an edit, ranking a limited set would truncate keyword pages.
  const [candidates] = await prisma.$queryRaw<AvailabilityRows>`
    SELECT EXISTS (
      SELECT 1 FROM "RecipeEmbedding" e
      JOIN "Recipe" r ON r.id = e."recipeId"
      WHERE ${Prisma.join(buildFilterConditions(filters), " AND ")}
        AND vector_dims(e.embedding) = ${embeddingDimensions}
    ) AS available
  `.catch(() => [{ available: false }]);

  if (!candidates.available) {
    return keywordSearchImpl(query, filters, limit, offset);
  }

  const semanticRanking = await rankSemantically(query, filters);

  if (semanticRanking.isErr()) {
    console.warn("Semantic search failed, using keyword only");

    return keywordSearchImpl(query, filters, limit, offset);
  }

  const keywordRanking = await readRecipes(() =>
    prisma.recipe.findMany({
      where: keywordMatches(query, filters),
      select: { id: true },
      orderBy: keywordOrder,
    }),
  );

  // A recipe can rank low in both lists and still lead the merged one, so a page is only right
  // when every match is ranked first. Ids are enough for that; load recipes for this page alone.
  const scores = new Map<string, number>();

  for (const ranking of [semanticRanking.value, keywordRanking]) {
    for (const [index, { id }] of ranking.entries()) {
      // Reciprocal Rank Fusion; k=60 is a common constant.
      scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + index));
    }
  }

  const page = Array.from(scores, ([id, score]) => ({ id, score }))
    .toSorted((a, b) => b.score - a.score)
    .slice(offset, offset + limit);

  return { results: await loadResults(page, query), total: scores.size };
}

function rankSemantically(
  query: string,
  filters: SearchFilters,
): ResultAsync<RankedRecipe[], AppError> {
  return embedSearchQuery(enhanceSearchQuery(query)).andThen((queryEmbedding) =>
    ResultAsync.fromPromise(
      prisma.$queryRaw<RankedRecipe[]>`
        SELECT id FROM (${semanticMatches(queryEmbedding, filters)}) AS matches
        ORDER BY similarity DESC, id
      `,
      (error) => toAppError(thrownValueSchema.parse(error)),
    ),
  );
}

function generateHighlights(recipe: RecipeWithRelations, query: string): string[] {
  const highlights: string[] = [];
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);

  if (terms.some((term) => recipe.title.toLowerCase().includes(term))) {
    highlights.push(recipe.title);
  }

  const description = recipe.description;

  if (description && terms.some((term) => description.toLowerCase().includes(term))) {
    highlights.push(description.slice(0, 150) + (description.length > 150 ? "..." : ""));
  }

  for (const ing of recipe.ingredients ?? []) {
    if (terms.some((term) => ing.name.toLowerCase().includes(term))) {
      highlights.push(`Ingredient: ${ing.name}`);
    }
  }

  return highlights.slice(0, 3);
}
