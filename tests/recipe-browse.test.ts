// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { errAsync } from "neverthrow";
import { ExternalApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import * as embeddings from "@/lib/embeddings";
import { browseRecipes } from "@/lib/recipe-browse";
import { getRecipeBySlug, listRecipes } from "@/lib/recipe-queries";
import { makeRecipe } from "./fixtures/recipe";

afterEach(() => vi.restoreAllMocks());

// Search needs details to rank recipes, but the grid should only receive the card fields.
test("search cards keep the byline without shipping the recipe body to the client", async () => {
  spyOnRecipeQueries(1);
  const page = await browseRecipes({ query: "soup", page: 1, sort: "title" });

  expect(page.recipes).toStrictEqual([
    {
      id: "side",
      title: "Soup",
      slug: "soup",
      description: null,
      totalTime: 30,
      cuisine: null,
      imageUrl: null,
      difficulty: "MEDIUM",
      createdBy: { name: "Ana" },
    },
  ]);
});

test.skipIf(process.env.RUN_EMBEDDING_DB_TESTS !== "1")(
  "cards leave steps on the detail page and neither public query returns a save key",
  async () => {
    const slug = randomUUID();

    const row = await prisma.recipe.create({
      data: {
        slug,
        title: slug,
        sourceType: "MANUAL",
        saveKey: randomUUID(),
        instructions: { create: { text: "Toast first." } },
      },
    });

    try {
      const { recipes: cards } = await listRecipes({ query: slug }, "card");
      expect(cards).toHaveLength(1);
      expect(cards[0]).toMatchObject({ id: row.id, createdBy: null });
      expect(cards[0]).not.toHaveProperty("instructions");
      expect(cards[0]).not.toHaveProperty("saveKey");

      const { recipes } = await listRecipes({ query: slug });
      const detail = await getRecipeBySlug(slug);

      for (const recipe of [recipes[0], detail]) {
        expect(recipe).toMatchObject({ instructions: [{ text: "Toast first." }] });
        expect(recipe).not.toHaveProperty("saveKey");
      }
    } finally {
      await prisma.recipe.delete({ where: { id: row.id } });
    }
  },
);

// The category index counts recipes with groupBy on course/cuisine, so its links
// must browse those exact rows rather than recipes that merely mention the word.
function spyOnRecipeQueries(total: number) {
  const embedding = vi
    .spyOn(embeddings, "generateEmbedding")
    .mockImplementation(() => errAsync(new ExternalApiError("fixture", "must not be called")));

  const findMany = vi
    .spyOn(prisma.recipe, "findMany")
    .mockResolvedValue([makeRecipe({ id: "side", course: "SIDE" })]);

  const count = vi.spyOn(prisma.recipe, "count").mockResolvedValue(total);

  return { embedding, findMany, count };
}

describe("browsing a category", () => {
  test("a course link filters by course instead of searching recipe text", async () => {
    const { embedding, findMany, count } = spyOnRecipeQueries(3);

    const result = await browseRecipes({ category: "side", page: 1, sort: "recent" });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { course: "SIDE" } }));
    expect(count).toHaveBeenCalledWith({ where: { course: "SIDE" } });
    expect(embedding).not.toHaveBeenCalled();
    expect(result.total).toBe(3);
    expect(result.recipes.map(({ id }) => id)).toEqual(["side"]);
  });

  test("a cuisine link matches the stored cuisine case-insensitively", async () => {
    const { embedding, findMany } = spyOnRecipeQueries(1);

    await browseRecipes({ category: "créole, american", page: 1, sort: "recent" });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { cuisine: { equals: "créole, american", mode: "insensitive" } },
      }),
    );
    expect(embedding).not.toHaveBeenCalled();
  });

  test("sorting and pagination apply across the whole category", async () => {
    const { findMany } = spyOnRecipeQueries(25);

    await browseRecipes({ category: " DESSERT ", page: 2, sort: "title" });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { course: "DESSERT" },
        orderBy: { title: "asc" },
        take: 20,
        skip: 20,
      }),
    );
  });

  test.each([
    { kind: "blank", category: "   " },
    { kind: "overlong", category: "x".repeat(101) },
  ])("a $kind category returns no recipes without querying", async ({ category }) => {
    const { findMany, count } = spyOnRecipeQueries(0);

    const result = await browseRecipes({ category, page: 1, sort: "recent" });

    expect(result).toEqual({ recipes: [], total: 0 });
    expect(findMany).not.toHaveBeenCalled();
    expect(count).not.toHaveBeenCalled();
  });
});
