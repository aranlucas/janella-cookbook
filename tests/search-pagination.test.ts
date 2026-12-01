// @vitest-environment node
import type { Prisma } from "@prisma/client";
import { afterEach, expect, test, vi } from "vitest";
import { errAsync } from "neverthrow";
import { ExternalApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import * as embeddings from "@/lib/embeddings";
import { hybridSearch } from "@/lib/search";
import { makeRecipe } from "./fixtures/recipe";

afterEach(() => vi.restoreAllMocks());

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
