// @vitest-environment node
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { prisma } from "@/lib/prisma";
import { getRecipeBySlug, listRecipes } from "@/lib/recipe-queries";

test("cards leave steps on the detail page and neither public query returns a save key", async () => {
  const slug = randomUUID();

  const row = await prisma.recipe.create({
    data: {
      slug,
      title: slug,
      sourceType: "MANUAL",
      saveKey: randomUUID(),
      instructions: { create: { text: "Toast first." } },
    },
  });

  try {
    const { recipes: cards } = await listRecipes({ query: slug }, "card");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ id: row.id, createdBy: null });
    expect(cards[0]).not.toHaveProperty("instructions");
    expect(cards[0]).not.toHaveProperty("saveKey");

    const { recipes } = await listRecipes({ query: slug });
    const detail = await getRecipeBySlug(slug);

    for (const recipe of [recipes[0], detail]) {
      expect(recipe).toMatchObject({ instructions: [{ text: "Toast first." }] });
      expect(recipe).not.toHaveProperty("saveKey");
    }
  } finally {
    await prisma.recipe.delete({ where: { id: row.id } });
  }
});
