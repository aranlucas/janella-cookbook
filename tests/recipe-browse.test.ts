// @vitest-environment node
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { errAsync } from "neverthrow";
import { apiError } from "@/lib/api-response";
import { DatabaseUnavailableError, ExternalApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import * as embeddings from "@/lib/embeddings";
import { browseRecipes, loadRecipeList, recipePageSchema } from "@/lib/recipe-browse";
import { getRecipeBySlug, listRecipes } from "@/lib/recipe-queries";
import { makeRecipe } from "./fixtures/recipe";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// Search needs details to rank recipes, but the grid should only receive the card fields.
test("search cards keep the byline without shipping the recipe body to the client", async () => {
  vi.spyOn(prisma, "$queryRaw").mockResolvedValue([{ available: false }]);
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

describe("recipe page parameters", () => {
  test.each([
    { page: undefined },
    { page: "" },
    { page: "bad" },
    { page: "0" },
    { page: "-2" },
    { page: "2.5" },
    { page: "Infinity" },
    { page: "1e309" },
    { page: "9007199254740991" },
    { page: "50002" },
    { page: ["2", "3"] },
  ])("falls back to page one for $page", ({ page }) => {
    expect(recipePageSchema.parse(page)).toBe(1);
  });

  test.each([
    { page: "1", skip: 0 },
    { page: "3", skip: 40 },
    { page: "50001", skip: 1_000_000 },
  ])("page $page requests offset $skip", async ({ page, skip }) => {
    const { findMany } = spyOnRecipeQueries(0);
    findMany.mockResolvedValue([]);
    const result = await browseRecipes({ page: recipePageSchema.parse(page), sort: "recent" });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ skip, take: 20 }));
    expect(result.recipes).toEqual([]);
  });
});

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

describe("recipe read failures", () => {
  const request = { page: 1, sort: "recent" } as const;
  const closed = Object.assign(new Error("private query text"), { code: "P1017" });

  test("a dropped page read recovers without repeating the successful count", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { findMany, count } = spyOnRecipeQueries(1);
    findMany.mockRejectedValueOnce(closed);
    const result = browseRecipes(request);
    expect(count).toHaveBeenCalledTimes(1);
    await vi.runAllTimersAsync();
    expect((await result).recipes.map(({ id }) => id)).toEqual(["side"]);
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(count).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(closed.message);
  });

  test("Prisma connection pressure retries the count without repeating a successful page", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { findMany, count } = spyOnRecipeQueries(1);

    const busy = new Prisma.PrismaClientKnownRequestError("private query text", {
      code: "P2037",
      clientVersion: Prisma.prismaVersion.client,
    });

    count.mockRejectedValueOnce(busy);

    const [page] = await Promise.all([browseRecipes(request), vi.runAllTimersAsync()]);
    expect(page.total).toBe(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(count).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(busy.message);
  });

  test("connection-limit responses signal a retry without returning driver text", async () => {
    const busy = Object.assign(new Error("private query text"), { code: "P2037" });
    const response = apiError(busy);
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("3");
    const body = await response.text();
    expect(body).toContain("DATABASE_UNAVAILABLE");
    expect(body).not.toContain(busy.message);
  });

  test("retrying a keyword count keeps the original model call and keyword rows", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(prisma, "$queryRaw").mockResolvedValue([{ available: true }]);
    const { findMany, count, embedding } = spyOnRecipeQueries(1);
    count.mockRejectedValueOnce(closed);
    const result = browseRecipes({ ...request, query: "soup" });
    await vi.runAllTimersAsync();
    expect((await result).total).toBe(1);
    expect(embedding).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(count).toHaveBeenCalledTimes(2);
  });

  test("a persistent disconnect stops and fails the page without disclosing the query", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { findMany, count } = spyOnRecipeQueries(1);
    count.mockRejectedValue(closed);

    await Promise.all([
      expect(browseRecipes(request)).rejects.toEqual(new DatabaseUnavailableError()),
      vi.runAllTimersAsync(),
    ]);
    expect(count).toHaveBeenCalledTimes(5);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  test.each(["", "private query text"])(
    "a permanent failure for '%s' never becomes zero matches",
    async (query) => {
      vi.spyOn(prisma, "$queryRaw").mockResolvedValue([{ available: false }]);
      const { findMany, count } = spyOnRecipeQueries(0);
      findMany.mockRejectedValue(Object.assign(new Error("private query text"), { code: "P2022" }));
      await expect(browseRecipes({ ...request, query })).rejects.toMatchObject({
        code: "DATABASE_ERROR",
      });
      expect(findMany).toHaveBeenCalledTimes(1);
      expect(count).toHaveBeenCalledTimes(1);
    },
  );

  test("the list UI distinguishes a failed read from a successful empty list", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { findMany } = spyOnRecipeQueries(0);
    findMany.mockRejectedValueOnce(new Error("private query text")).mockResolvedValue([]);

    await expect(loadRecipeList(browseRecipes(request))).resolves.toBeNull();
    await expect(loadRecipeList(browseRecipes(request))).resolves.toMatchObject({
      recipes: [],
      total: 0,
    });
  });

  test("successful reads with no matches still return an empty page", async () => {
    const { findMany } = spyOnRecipeQueries(0);
    findMany.mockResolvedValue([]);
    await expect(browseRecipes(request)).resolves.toMatchObject({ recipes: [], total: 0 });
  });
});
