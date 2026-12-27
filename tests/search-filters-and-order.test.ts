// @vitest-environment node
import type { Prisma } from "@prisma/client";
import { afterEach, expect, test, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { browseRecipes } from "@/lib/recipe-browse";
import { recordCook } from "@/lib/recipe-service";
import { hybridSearch, keywordSearch } from "@/lib/search";
import { makeRecipe } from "./fixtures/recipe";

// oxlint-disable-next-line anti-slop/no-module-mocking -- cache invalidation needs a running Next.js server
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

function prismaPromise<T>(value: T): Prisma.PrismaPromise<T> {
  const response = Object.defineProperty(Promise.resolve(value), Symbol.toStringTag, {
    value: "PrismaPromise",
  });

  // SAFETY: The fixture promise carries Prisma's required tag and resolves to the given rows.
  return response as Prisma.PrismaPromise<T>;
}

const conditions = (where: Prisma.RecipeWhereInput | undefined) => where?.AND;

function spyOnKeywordRows() {
  const findMany = vi
    .spyOn(prisma.recipe, "findMany")
    .mockImplementation(() => prismaPromise([makeRecipe()]));

  const count = vi.spyOn(prisma.recipe, "count").mockResolvedValue(1);

  return { findMany, count };
}

test("a keyword search by tag slug only matches recipes with one of those tags", async () => {
  const { findMany, count } = spyOnKeywordRows();
  await keywordSearch("soup", { tags: ["vegan", "quick"] });

  const tagFilter = { tags: { some: { slug: { in: ["vegan", "quick"] } } } };
  expect(conditions(findMany.mock.calls[0][0]?.where)).toContainEqual(tagFilter);
  // The total must count the same recipes the page shows.
  expect(conditions(count.mock.calls[0][0]?.where)).toContainEqual(tagFilter);
});

test("a ranked search by tag slug sends the slugs to the database", async () => {
  const query = vi.spyOn(prisma, "$queryRaw").mockResolvedValue([{ available: false }]);
  spyOnKeywordRows();
  await hybridSearch("soup", { tags: ["vegan"] });

  // The slug travels as a bound value inside the filter fragment, not in the SQL text.
  const sent = JSON.stringify(query.mock.calls[0]);
  expect(sent).toContain("_RecipeToTag");
  expect(sent).toContain('"vegan"');
});

test.each([
  ["title", [{ title: "asc" }, { id: "asc" }]],
  ["quick", [{ totalTime: "asc" }, { id: "asc" }]],
  ["popular", [{ cookCount: "desc" }, { updatedAt: "desc" }, { id: "asc" }]],
] as const)("a search sorted by %s orders every match", async (sort, orderBy) => {
  vi.spyOn(prisma, "$queryRaw").mockResolvedValue([{ available: false }]);
  const { findMany } = spyOnKeywordRows();

  await browseRecipes({ query: "soup", page: 2, sort });

  expect(findMany.mock.calls[0][0]).toMatchObject({ skip: 20, take: 20, orderBy });
});

test("browsing by Quickest orders equal times by id, so pages never repeat or skip a recipe", async () => {
  const findMany = vi
    .spyOn(prisma.recipe, "findMany")
    .mockImplementation(() => prismaPromise([makeRecipe()]));

  vi.spyOn(prisma.recipe, "count").mockResolvedValue(1);
  await browseRecipes({ page: 1, sort: "quick" });

  expect(findMany.mock.calls[0][0]?.orderBy).toEqual([{ totalTime: "asc" }, { id: "asc" }]);
});

test("recording a cook leaves the recipe's edit version alone", async () => {
  const update = vi.spyOn(prisma.recipe, "update");

  const query = vi
    .spyOn(prisma, "$queryRaw")
    .mockResolvedValue([{ id: "recipe", slug: "soup", cookCount: 3 }]);

  expect(await recordCook("recipe")).toEqual({
    success: true,
    data: { recipeId: "recipe", cookCount: 3 },
  });

  // Prisma's update would also set updatedAt, which makes an open edit form look stale.
  expect(update).not.toHaveBeenCalled();
  const [statement] = query.mock.calls[0];
  const sql = Array.isArray(statement) ? statement.join("?") : "";
  expect(sql).toContain('"cookCount" + 1');
  expect(sql).not.toContain("updatedAt");
});

test("recording a cook for a missing recipe reports it", async () => {
  vi.spyOn(prisma, "$queryRaw").mockResolvedValue([]);
  vi.spyOn(console, "error").mockImplementation(() => {});

  expect(await recordCook("missing")).toEqual({ success: false, error: "Recipe not found" });
});
