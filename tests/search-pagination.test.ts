// @vitest-environment node
import type { Prisma } from "@prisma/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { errAsync } from "neverthrow";
import { ExternalApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import * as embeddings from "@/lib/embeddings";
import { hybridSearch } from "@/lib/search";
import { makeRecipe } from "./fixtures/recipe";

beforeEach(() => {
  // These cases exercise a provider outage after eligible vectors were found.
  vi.spyOn(prisma, "$queryRaw").mockResolvedValue([{ available: true }]);
});

afterEach(() => vi.restoreAllMocks());

// Pages like the database does, so a test does not depend on which query asks for the rows.
function storeRecipes(ids: readonly string[]) {
  const stored = ids.map((id) => makeRecipe({ id }));

  return vi.spyOn(prisma.recipe, "findMany").mockImplementation((query) => {
    const skip = query?.skip ?? 0;
    const rows = stored.slice(skip, skip + (query?.take ?? stored.length));

    const response = Object.defineProperty(Promise.resolve(rows), Symbol.toStringTag, {
      value: "PrismaPromise",
    });

    // SAFETY: The fixture promise carries Prisma's required tag and resolves to recipe rows.
    return response as Prisma.PrismaPromise<typeof rows>;
  });
}

test("an offline first page reads its keyword rows once", async () => {
  vi.spyOn(embeddings, "generateEmbedding").mockImplementation(() =>
    errAsync(new ExternalApiError("fixture", "offline")),
  );

  const list = storeRecipes(["first", "second", "third", "fourth", "fifth"]);
  const count = vi.spyOn(prisma.recipe, "count").mockResolvedValue(5);

  const page = await hybridSearch("Soup", {}, 1, 0);

  if (page.isErr()) {
    throw page.error;
  }

  expect(page.value.results.map(({ recipe }) => recipe.id)).toEqual(["first"]);
  expect(page.value.total).toBe(5);
  expect(list).toHaveBeenCalledTimes(1);
  expect(count).toHaveBeenCalledTimes(1);
});

test("provider failure returns the requested keyword page and the total match count", async () => {
  const firstPage = [makeRecipe({ id: "tomato" }), makeRecipe({ id: "potato" })];
  const secondPage = [makeRecipe({ id: "onion" }), makeRecipe({ id: "carrot" })];

  vi.spyOn(embeddings, "generateEmbedding").mockImplementation(() =>
    errAsync(new ExternalApiError("fixture", "offline")),
  );

  vi.spyOn(prisma.recipe, "findMany").mockImplementation((query) => {
    const rows = query?.take === 2 && query.skip === 2 ? secondPage : [...firstPage, ...secondPage];

    const response = Object.defineProperty(Promise.resolve(rows), Symbol.toStringTag, {
      value: "PrismaPromise",
    });

    // SAFETY: The fixture promise carries Prisma's required tag and resolves to recipe rows.
    return response as Prisma.PrismaPromise<typeof rows>;
  });

  vi.spyOn(prisma.recipe, "count").mockResolvedValue(7);

  const result = await hybridSearch("Soup", {}, 2, 2);

  if (result.isErr()) {
    throw result.error;
  }

  expect(result.value.results.map(({ recipe }) => recipe.id)).toEqual(["onion", "carrot"]);
  expect(result.value.total).toBe(7);
});

test("offline search returns a deep page", async () => {
  vi.spyOn(embeddings, "generateEmbedding").mockImplementation(() =>
    errAsync(new ExternalApiError("fixture", "offline")),
  );

  const list = storeRecipes(["one", "two", "three", "four", "five", "six", "seven"]);

  vi.spyOn(prisma.recipe, "count").mockResolvedValue(7);

  const page = await hybridSearch("Soup", {}, 2, 4);

  if (page.isErr()) {
    throw page.error;
  }

  expect(page.value.results.map(({ recipe }) => recipe.id)).toEqual(["five", "six"]);
  expect(page.value.total).toBe(7);
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ skip: 4, take: 2 }));
});
