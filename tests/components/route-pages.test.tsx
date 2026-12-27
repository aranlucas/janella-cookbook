// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { Children, isValidElement, type ReactNode } from "react";
import { RecipeListError } from "@/components/recipe/recipe-list-error";
import { prisma } from "@/lib/prisma";
import * as recipeQueries from "@/lib/recipe-queries";
import type { RecipeWithRelations } from "@/types/recipe";
import { firstParam } from "@/lib/recipe-browse";

interface PageElementProps {
  readonly children: ReactNode;
}

// oxlint-disable-next-line anti-slop/no-module-mocking -- the session reads request cookies, which only a Next request has
vi.mock("@/lib/session", () => ({ getViewer: () => Promise.resolve(null) }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- notFound and redirect throw framework signals outside a Next request
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (target: string) => {
    throw new Error(`NEXT_REDIRECT ${target}`);
  },
}));

// oxlint-disable-next-line anti-slop/no-module-mocking -- the Next data cache needs a running server
vi.mock("next/cache", () => ({ unstable_cache: <T,>(read: T) => read }));

const { default: CookPage } = await import("@/app/cooks/[id]/page");
const { default: CategoriesPage } = await import("@/app/categories/page");

afterEach(() => vi.restoreAllMocks());

const cook = {
  id: "u1",
  name: "Ana",
  email: "ana@example.test",
  emailVerified: true,
  image: null,
  role: null,
  createdAt: new Date("2024-01-01T00:00:00Z"),
  updatedAt: new Date("2024-01-01T00:00:00Z"),
};

function cookProps(page: string | undefined) {
  return { params: Promise.resolve({ id: "u1" }), searchParams: Promise.resolve({ page }) };
}

function recipeList(total: number): recipeQueries.RecipeList<RecipeWithRelations> {
  return { recipes: [], total, limit: 20, offset: 0, hasMore: false };
}

test("a failed database read for a cook is an error, not a missing cook", async () => {
  vi.spyOn(prisma.user, "findUnique").mockRejectedValue(new Error("connection refused"));

  await expect(CookPage(cookProps(""))).rejects.toThrow("connection refused");
});

test("a cook that does not exist is a 404", async () => {
  vi.spyOn(prisma.user, "findUnique").mockResolvedValue(null);

  await expect(CookPage(cookProps(""))).rejects.toThrow("NEXT_NOT_FOUND");
});

test("a page number past the end of a cook's recipes goes to the last page", async () => {
  vi.spyOn(prisma.user, "findUnique").mockResolvedValue(cook);
  vi.spyOn(recipeQueries, "listRecipes").mockResolvedValue(recipeList(41));

  await expect(CookPage(cookProps("9"))).rejects.toThrow("NEXT_REDIRECT /cooks/u1?page=3");
});

test("a cook with no recipes still renders the empty state", async () => {
  vi.spyOn(prisma.user, "findUnique").mockResolvedValue(cook);
  vi.spyOn(recipeQueries, "listRecipes").mockResolvedValue(recipeList(0));

  expect(isValidElement(await CookPage(cookProps("")))).toBe(true);
});

// A cached empty list would show "No categories yet" for a day after one failed read.
test("a failed categories read renders the load error, not the empty state", async () => {
  vi.spyOn(prisma.recipe, "groupBy").mockRejectedValue(new Error("connection refused"));

  const page = await CategoriesPage();

  if (!isValidElement<PageElementProps>(page)) {
    throw new Error("The page did not render an element");
  }

  const [content] = Children.toArray(page.props.children);
  expect(isValidElement(content) && content.type).toBe(RecipeListError);
});

test("a repeated URL parameter uses its first value", () => {
  expect(firstParam(["a", "b"])).toBe("a");
  expect(firstParam("a")).toBe("a");
  expect(firstParam([])).toBeUndefined();
});
