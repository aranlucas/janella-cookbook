import { prisma } from "@/lib/prisma";
import { readRecipes } from "@/lib/recipe-queries";

export interface CategoryEntry {
  readonly name: string;
  /** The value the category link filters by. Matching is case-insensitive. */
  readonly value: string;
  readonly count: number;
  readonly type: "course" | "cuisine";
}

export function formatCategoryName(value: string): string {
  return value
    .split(",")
    .map((segment) =>
      segment
        .trim()
        .split(/\s+/)
        .map((word) =>
          word.length > 0 ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : "",
        )
        .join(" "),
    )
    .join(", ");
}

/**
 * Course and cuisine groups with recipe counts, largest first. A failed read throws, so a cache
 * never stores an outage as an empty list.
 */
export async function loadCategories(): Promise<CategoryEntry[]> {
  const [courses, cuisines] = await readRecipes(() =>
    Promise.all([
      prisma.recipe.groupBy({
        by: ["course"],
        _count: true,
        where: { course: { not: null } },
      }),
      prisma.recipe.groupBy({
        by: ["cuisine"],
        _count: true,
        where: { cuisine: { not: null } },
      }),
    ]),
  );

  // Cuisine is free text, and the recipe filter ignores letter case, so "Thai" and "thai" are one
  // category. Older edits stored blank cuisines; they have no name and no filterable link.
  const cuisineCounts = new Map<string, number>();

  for (const { cuisine, _count: count } of cuisines) {
    const key = cuisine?.trim().toLowerCase();

    if (key) {
      cuisineCounts.set(key, (cuisineCounts.get(key) ?? 0) + count);
    }
  }

  return [
    ...courses.flatMap(({ course, _count: count }) =>
      course
        ? [{ name: formatCategoryName(course), value: course, count, type: "course" as const }]
        : [],
    ),
    ...[...cuisineCounts].map(([value, count]) => ({
      name: formatCategoryName(value),
      value,
      count,
      type: "cuisine" as const,
    })),
  ].toSorted((a, b) => b.count - a.count);
}
