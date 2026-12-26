// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { listRecipes } from "@/lib/recipe-queries";
import { saveRecipe, updateRecipeAs } from "@/lib/recipe-service";
import { cook } from "./fixtures/recipe";

// oxlint-disable-next-line anti-slop/no-module-mocking -- revalidation requires a Next request
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- keep deferred embeddings outside the database test
vi.mock("next/server", () => ({ after: vi.fn() }));

const admin = { ...cook, role: "admin" } as const;
const title = "Tag test 麻婆豆腐!";

const firstTags = ["豆腐", "Quick 豆腐", "!!!", "Crème brûlée"];
const secondTags = ["寿司", "Quick 寿司", "???", "Creme brulee"];

afterEach(async () => {
  await prisma.recipe.deleteMany({ where: { title } });
  await prisma.tag.deleteMany({
    where: {
      name: { in: [...firstTags, ...secondTags, "味噌", "が", "か\u3099"] },
      recipes: { none: {} },
    },
  });
});

async function save(tags: string[]) {
  const result = await saveRecipe(
    {
      title,
      tags,
      sourceType: "MANUAL",
      ingredients: [{ name: "salt" }],
      instructions: [{ text: "Mix." }],
    },
    undefined,
    null,
  );

  if (!result.success) {
    throw new Error(result.error);
  }

  return result.data;
}

// Losing characters in the URL must not make a tag filter return another cook's recipe.
test("distinct names remain independently searchable even when their ASCII slugs coincide", async () => {
  const first = await save(firstTags);
  const second = await save(secondTags);
  expect(first.tags.map((t) => t.name).toSorted()).toEqual(firstTags.toSorted());
  expect(second.tags.map((t) => t.name).toSorted()).toEqual(secondTags.toSorted());
  expect(first.tags).toContainEqual(expect.objectContaining({ slug: "creme-brulee" }));
  await Promise.all(
    [first, second].flatMap((recipe) =>
      recipe.tags.map(async ({ slug }) => {
        expect(slug).toMatch(/^.{1,100}$/);
        expect((await listRecipes({ tag: slug })).recipes.map((r) => r.id)).toEqual([recipe.id]);
      }),
    ),
  );
});

// A blank legacy slug belongs only to its original tag. An edit must keep that row intact.
test("an edit keeps the legacy ID and reuses canonically equivalent tag names", async () => {
  const legacy = await prisma.tag.create({ data: { name: "味噌", slug: "" } });
  const original = await save(["味噌", "が"]);
  const other = await save(["か\u3099"]);

  const edited = await updateRecipeAs(admin, original.id, {
    tags: ["味噌", " が ", "か\u3099", "寿司", " "],
  });

  if (!edited.success) {
    throw new Error(edited.error);
  }

  expect(edited.data.tags).toHaveLength(3);
  expect(edited.data.tags).toContainEqual(legacy);
  expect(edited.data.tags).toContainEqual(other.tags[0]);
  expect(other.tags[0]?.name).toBe("が");
  expect((await listRecipes({ query: "寿司" })).recipes.map((r) => r.id)).toEqual([original.id]);
});
