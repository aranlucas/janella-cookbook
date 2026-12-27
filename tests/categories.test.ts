// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { loadCategories } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

afterEach(() => vi.restoreAllMocks());

function stubGroups(courses: unknown[], cuisines: unknown[]) {
  // SAFETY: groupBy's overloaded generic return type cannot be named. Rows carry only the grouped field and count.
  return vi
    .spyOn(prisma.recipe, "groupBy")
    .mockResolvedValueOnce(courses as never)
    .mockResolvedValueOnce(cuisines as never);
}

test("cuisines that differ only in letter case or padding are one category with the summed count", async () => {
  stubGroups(
    [{ course: "DINNER", _count: 1 }],
    [
      { cuisine: "Thai", _count: 2 },
      { cuisine: "thai", _count: 1 },
      { cuisine: " THAI ", _count: 1 },
      { cuisine: "  ", _count: 5 },
      { cuisine: "Italian", _count: 3 },
    ],
  );

  const categories = await loadCategories();
  const cuisines = categories.filter(({ type }) => type === "cuisine");

  expect(cuisines).toStrictEqual([
    { name: "Thai", value: "thai", count: 4, type: "cuisine" },
    { name: "Italian", value: "italian", count: 3, type: "cuisine" },
  ]);
  expect(categories.at(-1)).toStrictEqual({
    name: "Dinner",
    value: "DINNER",
    count: 1,
    type: "course",
  });
});

// A caller that caches the result must never receive an outage as an empty list.
test("a failed database read rejects instead of returning no categories", async () => {
  vi.spyOn(prisma.recipe, "groupBy").mockRejectedValue(new Error("connection refused"));

  await expect(loadCategories()).rejects.toThrow("Could not load recipes");
});
