import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ManualRecipeForm } from "@/components/forms/manual-recipe-form";
import { createRecipe } from "@/lib/actions";
import type { RecipeInputSchema } from "@/lib/validations";
import { makeRecipe } from "../fixtures/recipe";

// oxlint-disable-next-line anti-slop/no-module-mocking -- Server Actions need a running Next.js server
vi.mock("@/lib/actions", () => ({ createRecipe: vi.fn(), updateRecipe: vi.fn() }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- the App Router is not mounted in jsdom
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

beforeEach(() => {
  localStorage.clear();
  vi.mocked(createRecipe).mockResolvedValue({ success: true, data: makeRecipe() });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const draft: RecipeInputSchema = {
  title: "Stew",
  sourceType: "URL_IMPORT",
  prepTime: 10,
  cookTime: 20,
  ingredients: [{ name: "Beef" }],
  instructions: [{ text: "Simmer." }],
};

// The form has no total field, so a wrong total could not be seen or corrected.
test.each([
  ["a total that only added up the times follows them", 30, 100],
  ["a longer total, with time to rest, is kept", 480, 480],
  ["a longer total never ends up below its parts", 60, 100],
])("correcting an imported cook time: %s", async (_name, totalTime, saved) => {
  render(<ManualRecipeForm draft={{ ...draft, totalTime }} onSuccess={vi.fn()} />);

  fireEvent.change(screen.getByLabelText("Cook Time (min)"), { target: { value: "90" } });
  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));

  await waitFor(() => expect(createRecipe).toHaveBeenCalledTimes(1));
  expect(vi.mocked(createRecipe).mock.calls[0][0].totalTime).toBe(saved);
});

test("opening the editor without changes does not hide a newer version later", async () => {
  const visit = render(<ManualRecipeForm initialData={makeRecipe({ title: "Old soup" })} />);
  await waitFor(() => expect(screen.getByLabelText("Recipe Title *")).toBeTruthy());
  visit.unmount();

  const newer = makeRecipe({ title: "New soup", updatedAt: new Date("2026-02-01") });
  render(<ManualRecipeForm initialData={newer} />);

  expect(screen.getByLabelText<HTMLInputElement>("Recipe Title *").value).toBe("New soup");
});

test("unsaved edits are still there after leaving the editor", () => {
  const recipe = makeRecipe({ title: "Old soup" });
  const visit = render(<ManualRecipeForm initialData={recipe} />);
  fireEvent.change(screen.getByLabelText("Recipe Title *"), { target: { value: "My soup" } });
  visit.unmount();

  render(<ManualRecipeForm initialData={recipe} />);

  expect(screen.getByLabelText<HTMLInputElement>("Recipe Title *").value).toBe("My soup");
});
