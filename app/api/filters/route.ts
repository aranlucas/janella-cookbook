/**
 * GET /api/filters - Get available filter options
 *
 * This endpoint returns the available filter values based on recipes
 * currently in the database. Useful for building dynamic filter UIs
 * and for LLMs to understand what values are valid for filtering.
 *
 * Response:
 * {
 *   success: true,
 *   data: {
 *     cuisines: string[] - Distinct cuisines in the database
 *     courses: Course[] - Courses that have recipes
 *     difficulties: Difficulty[] - Difficulties that have recipes
 *     tags: Array<{ id, name, slug, recipeCount: number }>
 *     timeRange: { min, max } - Range of totalTime values
 *     counts: {
 *       total: number - Total recipe count
 *       favorites: number - Recipes at least one member has favorited
 *       byCourse: Record<Course, number>
 *       byDifficulty: Record<Difficulty, number>
 *     }
 *   }
 * }
 */

import { ResultAsync } from "neverthrow";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError } from "@/lib/api-response";
import { thrownValueSchema, toAppError } from "@/lib/errors";
import type { Course, Difficulty } from "@prisma/client";

export function GET() {
  return ResultAsync.fromPromise(
    Promise.all([
      prisma.recipe
        .findMany({
          where: { cuisine: { not: null } },
          select: { cuisine: true },
          distinct: ["cuisine"],
          orderBy: { cuisine: "asc" },
        })
        .then((results) => results.map((r) => r.cuisine).filter((c): c is string => c !== null)),

      prisma.tag.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          _count: { select: { recipes: true } },
        },
        orderBy: { name: "asc" },
      }),

      prisma.recipe.aggregate({
        _min: { totalTime: true },
        _max: { totalTime: true },
        _count: { id: true },
      }),

      prisma.recipe.count({ where: { favoritedBy: { some: {} } } }),

      prisma.recipe.groupBy({
        by: ["course"],
        _count: { course: true },
      }),

      prisma.recipe.groupBy({
        by: ["difficulty"],
        _count: { difficulty: true },
      }),
    ]),
    (error) => toAppError(thrownValueSchema.parse(error)),
  )
    .map(([cuisines, tags, timeRange, favoriteCount, courseCounts, difficultyCounts]) => {
      const courses: Course[] = [];
      const byCourse: Partial<Record<Course, number>> = {};

      for (const item of courseCounts) {
        if (item.course) {
          const { _count: count } = item;
          courses.push(item.course);
          byCourse[item.course] = count.course;
        }
      }

      const difficulties: Difficulty[] = [];
      const byDifficulty: Partial<Record<Difficulty, number>> = {};

      for (const item of difficultyCounts) {
        if (item.difficulty) {
          const { _count: count } = item;
          difficulties.push(item.difficulty);
          byDifficulty[item.difficulty] = count.difficulty;
        }
      }

      const { _min: minimum, _max: maximum, _count: countAll } = timeRange;

      return {
        cuisines,
        courses,
        difficulties,
        tags: tags.map((tag) => {
          const { _count: count } = tag;

          return {
            id: tag.id,
            name: tag.name,
            slug: tag.slug,
            recipeCount: count.recipes,
          };
        }),
        timeRange: {
          min: minimum.totalTime ?? 0,
          max: maximum.totalTime ?? 0,
        },
        counts: {
          total: countAll.id,
          favorites: favoriteCount,
          byCourse,
          byDifficulty,
        },
      };
    })
    .match(
      (data) => apiSuccess(data),
      (error) => apiError(thrownValueSchema.parse(error)),
    );
}
