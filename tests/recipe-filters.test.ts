// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { GET } from "@/app/api/filters/route";
import { prisma } from "@/lib/prisma";
import { makeRecipe } from "./fixtures/recipe";

afterEach(() => vi.restoreAllMocks());

test("filters reuse grouped options and include unclassified recipes in the total", async () => {
  const findMany = vi.spyOn(prisma.recipe, "findMany");
  findMany.mockResolvedValue([makeRecipe({ cuisine: "Thai" })]);
  const count = vi.spyOn(prisma.recipe, "count").mockResolvedValue(1);
  vi.spyOn(prisma.tag, "findMany").mockResolvedValue([]);

  const group = {
    ...makeRecipe(),
    _avg: undefined,
    _min: undefined,
    _max: undefined,
    _sum: undefined,
  };

  vi.spyOn(prisma.recipe, "groupBy")
    .mockResolvedValueOnce([
      { ...group, course: "DINNER", _count: { course: 2 } },
      { ...group, _count: { course: 0 } },
    ])
    .mockResolvedValueOnce([{ ...group, difficulty: "EASY", _count: { difficulty: 3 } }]);

  const aggregate = vi.spyOn(prisma.recipe, "aggregate");
  vi.mocked(aggregate, { partial: true }).mockResolvedValue({
    _count: { id: 3 },
    _min: { totalTime: 10 },
    _max: { totalTime: 30 },
  });

  const response = await GET();
  expect(aggregate.mock.calls[0]?.[0]).not.toHaveProperty("where");
  expect(findMany).toHaveBeenCalledTimes(1);
  expect(count).toHaveBeenCalledTimes(1);
  expect(await response.json()).toMatchObject({
    success: true,
    data: {
      cuisines: ["Thai"],
      courses: ["DINNER"],
      difficulties: ["EASY"],
      timeRange: { min: 10, max: 30 },
      counts: { total: 3, favorites: 1, byCourse: { DINNER: 2 }, byDifficulty: { EASY: 3 } },
    },
  });
});

test("an empty cookbook offers no filters and no invented cooking time", async () => {
  vi.spyOn(prisma.recipe, "findMany").mockResolvedValue([]);
  vi.spyOn(prisma.tag, "findMany").mockResolvedValue([]);
  vi.spyOn(prisma.recipe, "count").mockResolvedValue(0);
  vi.spyOn(prisma.recipe, "groupBy").mockResolvedValue([]);
  vi.mocked(vi.spyOn(prisma.recipe, "aggregate"), { partial: true }).mockResolvedValue({
    _count: { id: 0 },
    _min: { totalTime: null },
    _max: { totalTime: null },
  });

  const response = await GET();
  expect(await response.json()).toMatchObject({
    success: true,
    data: {
      cuisines: [],
      courses: [],
      difficulties: [],
      tags: [],
      timeRange: { min: 0, max: 0 },
      counts: { total: 0, favorites: 0, byCourse: {}, byDifficulty: {} },
    },
  });
});
