// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { updateRecipeAs } from "@/lib/recipe-service";
import { cook, makeRecipe } from "./fixtures/recipe";

// Next hooks require a live request; their frozen ESM namespaces cannot be spied on.
// oxlint-disable-next-line anti-slop/no-module-mocking -- framework request hooks have no injectable test boundary
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- suppress deferred work outside a Next request
vi.mock("next/server", () => ({ after: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

function setupTiming(totalTime = 30) {
  vi.spyOn(prisma.recipe, "findUnique").mockResolvedValue(
    makeRecipe({ cuisine: "Thai", totalTime }),
  );
  const update = vi.spyOn(prisma.recipe, "update").mockResolvedValue(makeRecipe());
  vi.spyOn(prisma, "$executeRaw").mockResolvedValue(1);
  vi.spyOn(prisma, "$transaction").mockImplementation((run) => run(prisma));

  return update;
}

interface TimingCase {
  readonly input: Parameters<typeof updateRecipeAs>[2];
  readonly totalTime: number | null | undefined;
}

// Explicit null clears a stored component; omission preserves the other component.
const cases: readonly TimingCase[] = [
  { input: { cookTime: null }, totalTime: 10 },
  { input: { prepTime: null, cookTime: null }, totalTime: null },
  { input: { prepTime: null, totalTime: 45 }, totalTime: 45 },
  { input: { notes: "Keep the custom total" }, totalTime: undefined },
];

test.each(cases)("timing update $input writes total $totalTime", async ({ input, totalTime }) => {
  const update = setupTiming();
  const result = await updateRecipeAs(cook, "recipe", input);

  expect(result.success).toBe(true);
  expect(update).toHaveBeenCalledOnce();
  expect(update.mock.calls[0]?.[0].data.totalTime).toBe(totalTime);
});

// The edit form has no total field and always submits both other times. Renaming a dish that chills
// overnight must not shorten it to its hands-on time.
test.each([
  ["both times are unchanged", { title: "Trifle", prepTime: 10, cookTime: 20 }, 480],
  ["a time is corrected", { prepTime: 15, cookTime: 20 }, 480],
  ["the parts outgrow it", { prepTime: 10, cookTime: 600 }, 610],
])("a saved total that includes chilling, when %s", async (_name, input, totalTime) => {
  const update = setupTiming(480);

  await updateRecipeAs(cook, "recipe", input);

  expect(update.mock.calls[0]?.[0].data.totalTime).toBe(totalTime);
});

// The edit form submits "" for an emptied field. Saving it must clear the value
// like createRecipe does; a stored "" cuisine became a nameless /categories card
// linking to an unfiltered /?category= page.
test("an emptied cuisine is stored as null, not an empty category", async () => {
  const update = setupTiming();

  const result = await updateRecipeAs(cook, "recipe", { cuisine: "  ", notes: "" });

  expect(result.success).toBe(true);
  expect(update.mock.calls[0]?.[0].data).toMatchObject({ cuisine: null, notes: null });
});

test("submitted text is trimmed and omitted fields are preserved", async () => {
  const update = setupTiming();

  await updateRecipeAs(cook, "recipe", { cuisine: " Thai " });

  const data = update.mock.calls[0]?.[0].data;

  expect(data?.cuisine).toBe("Thai");
  expect(data?.description).toBeUndefined();
  expect(data?.notes).toBeUndefined();
});
