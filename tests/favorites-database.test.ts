// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, test } from "vitest";
import { prisma } from "@/lib/prisma";
import { listRecipes } from "@/lib/recipe-queries";
import { setFavorite } from "@/lib/recipe-service";
import { keywordSearch } from "@/lib/search";

// Requires an isolated pgvector database. CI opts in after applying the schema.
describe.skipIf(process.env.RUN_EMBEDDING_DB_TESTS !== "1")("favorites in the database", () => {
  const run = randomUUID();
  const member = (name: string) => ({ id: `${name}-${run}`, name, role: "member" as const });
  const ana = member("ana");
  const marcus = member("marcus");
  const title = `Favorite isolation ${run}`;

  afterAll(async () => {
    await prisma.recipe.deleteMany({ where: { title } });
    await prisma.user.deleteMany({ where: { id: { in: [ana.id, marcus.id] } } });
  });

  // The pre-account cookbook had one shared flag. A member's list must never leak into another's.
  test("one member's favorite is invisible to another member", async () => {
    await prisma.user.createMany({
      data: [ana, marcus].map(({ id, name }) => ({ id, name, email: `${id}@example.com` })),
    });

    const recipe = await prisma.recipe.create({
      data: { title, slug: run, sourceType: "MANUAL", searchText: title, createdById: marcus.id },
    });

    expect(await setFavorite(ana, recipe.id, true)).toEqual({
      success: true,
      data: { recipeId: recipe.id, isFavorite: true },
    });
    // Pressing Favorite twice (a retried request) keeps one row instead of failing.
    expect((await setFavorite(ana, recipe.id, true)).success).toBe(true);

    const idsFor = async (userId: string) =>
      (await listRecipes({ favoritedBy: userId, query: title })).recipes.map((item) => item.id);

    expect(await idsFor(ana.id)).toEqual([recipe.id]);
    expect(await idsFor(marcus.id)).toEqual([]);

    const searched = await keywordSearch(title, { favoritedBy: marcus.id });

    expect(searched.isOk() && searched.value.total).toBe(0);

    expect(await setFavorite(ana, recipe.id, false)).toMatchObject({ data: { isFavorite: false } });
    expect(await idsFor(ana.id)).toEqual([]);
  });

  test("a recipe outlives the member who shared it, without a byline", async () => {
    const recipe = await prisma.recipe.findFirstOrThrow({
      where: { title },
      include: { createdBy: { select: { id: true, name: true } } },
    });

    expect(recipe.createdBy?.id).toBe(marcus.id);

    await prisma.user.delete({ where: { id: marcus.id } });

    expect(
      await prisma.recipe.findUnique({ where: { id: recipe.id }, select: { createdById: true } }),
    ).toEqual({ createdById: null });
  });
});
