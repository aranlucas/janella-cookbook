// @vitest-environment node

import { expect, test, vi } from "vitest";
import { okAsync } from "neverthrow";
import { generateSearchText } from "@/lib/embeddings";
import { createRecipeSearchProjection } from "@/lib/search-projection";

const savedRecipe = {
  id: "recipe",
  title: "Tomato soup",
  tags: [{ name: "Weeknight" }],
  ingredients: [{ name: "cardamom" }],
  instructions: [{ text: "Toast the spices." }, { text: "Simmer the tomatoes." }],
  searchText: "Tomato soup Weeknight cardamom Toast the spices. Simmer the tomatoes.",
};

function setupProjection() {
  const embedding = Array.from({ length: 1024 }, () => 0.25);
  const generateEmbedding = vi.fn(() => okAsync(embedding));
  const invalidate = vi.fn().mockResolvedValue(1);
  const persistEmbedding = vi.fn().mockResolvedValue(1);

  const projection = createRecipeSearchProjection<null>({
    generateSearchText,
    generateEmbedding,
    invalidate,
    persistEmbedding,
  });

  return { projection, embedding, generateEmbedding, invalidate, persistEmbedding };
}

test("editing searchable tags invalidates the old projection and indexes the new text", async () => {
  const { projection, embedding, generateEmbedding, invalidate, persistEmbedding } =
    setupProjection();

  const updatedRecipe = { ...savedRecipe, tags: [{ name: "Make ahead" }] };
  const expectedText = "Tomato soup Make ahead cardamom Toast the spices. Simmer the tomatoes.";

  const { recipe, searchTextChanged } = await projection.update(null, updatedRecipe);

  expect(searchTextChanged).toBe(true);
  expect(recipe.searchText).toBe(expectedText);
  expect(invalidate).toHaveBeenCalledWith(null, "recipe", expectedText);
  expect(generateEmbedding).not.toHaveBeenCalled();

  await projection.embeddingJob(recipe.id, recipe.searchText)();

  expect(generateEmbedding).toHaveBeenCalledWith(expectedText);
  expect(persistEmbedding).toHaveBeenCalledWith("recipe", embedding, expectedText);
});

test("editing a private note preserves the existing search projection", async () => {
  const { projection, invalidate } = setupProjection();

  const result = await projection.update(null, { ...savedRecipe, notes: "Buy fresh tomatoes" });

  expect(result.searchTextChanged).toBe(false);
  expect(result.recipe.searchText).toBe(savedRecipe.searchText);
  expect(invalidate).not.toHaveBeenCalled();
});
