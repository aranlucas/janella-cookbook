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

test("an offline first page uses the keyword rows already read for ranking", async () => {
  vi.spyOn(embeddings, "generateEmbedding").mockImplementation(() =>
    errAsync(new ExternalApiError("fixture", "offline")),
  );
  const first = makeRecipe({ id: "first" });

  const list = vi
    .spyOn(prisma.recipe, "findMany")
    .mockResolvedValueOnce([first, makeRecipe({ id: "second" })])
    .mockResolvedValue([first]);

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

test("offline search fetches a page beyond the prefetched candidates", async () => {
  vi.spyOn(embeddings, "generateEmbedding").mockImplementation(() =>
    errAsync(new ExternalApiError("fixture", "offline")),
  );

  const list = vi
    .spyOn(prisma.recipe, "findMany")
    .mockResolvedValueOnce(["one", "two", "three", "four"].map((id) => makeRecipe({ id })))
    .mockResolvedValue([makeRecipe({ id: "five" }), makeRecipe({ id: "six" })]);

  vi.spyOn(prisma.recipe, "count").mockResolvedValue(7);

  const page = await hybridSearch("Soup", {}, 2, 4);

  if (page.isErr()) {
    throw page.error;
  }

  expect(page.value.results.map(({ recipe }) => recipe.id)).toEqual(["five", "six"]);
  expect(page.value.total).toBe(7);
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ skip: 4, take: 2 }));
});
