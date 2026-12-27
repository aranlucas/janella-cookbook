import { zodResolver } from "@hookform/resolvers/zod";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { afterEach, expect, test, vi } from "vitest";
import { AdditionalRecipeFields, IngredientFields } from "@/components/forms/recipe-form-sections";
import { recipeInputSchema, type RecipeInputSchema } from "@/lib/validations";

// oxlint-disable-next-line anti-slop/no-module-mocking -- the toast is not under test and needs a provider
vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const values: RecipeInputSchema = {
  title: "Soup",
  sourceType: "MANUAL",
  imageUrl: "",
  tags: [],
  ingredients: [{ quantity: "", unit: "", name: "", notes: "", group: "" }],
  instructions: [{ text: "Stir" }],
};

const onSave = vi.fn<(data: RecipeInputSchema) => void>();

function Harness() {
  const form = useForm<RecipeInputSchema>({
    resolver: zodResolver(recipeInputSchema),
    defaultValues: values,
  });

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => {
          form
            .handleSubmit(onSave)(event)
            .catch(() => {});
        }}
      >
        <IngredientFields open onToggle={vi.fn()} />
        <AdditionalRecipeFields open onToggle={vi.fn()} />
        <button type="submit">Save</button>
      </form>
    </FormProvider>
  );
}

test("an invalid image URL is shown on its own field and marks it invalid", async () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText("Image URL"), { target: { value: "photo.jpg" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect((await screen.findByText("Invalid image URL")).textContent).toBe("Invalid image URL");
  expect(screen.getByLabelText("Image URL").getAttribute("aria-invalid")).toBe("true");
});

test("commas and spaces survive while tags are typed, and tags are saved trimmed", async () => {
  render(<Harness />);
  const tags = screen.getByLabelText<HTMLInputElement>("Tags (comma-separated)");

  for (const typed of [
    "quick,",
    "quick, ",
    "quick, easy",
    "quick, easy, ",
    "quick, easy, one pot",
  ]) {
    fireEvent.change(tags, { target: { value: typed } });
    // The box must show exactly what was typed. It used to drop the comma and the space.
    expect(tags.value).toBe(typed);
  }

  fireEvent.change(screen.getByLabelText("Ingredient 1 name"), { target: { value: "Salt" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  expect(onSave.mock.calls[0][0].tags).toEqual(["quick", "easy", "one pot"]);
});

test.each([
  ["1 1/2 cups flour", "1 1/2", "cups", "flour"],
  ["1⁄2 tsp salt", "1⁄2", "tsp", "salt"],
  ["2-3 cloves garlic", "2-3", "cloves", "garlic"],
  ["⅚ cup milk", "⅚", "cup", "milk"],
])(
  "bulk adding '%s' keeps the whole amount in the quantity field",
  (line, quantity, unit, name) => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText(/Bulk add/), { target: { value: line } });
    fireEvent.click(screen.getByRole("button", { name: "Add Lines" }));

    expect(screen.getByLabelText<HTMLInputElement>("Ingredient 1 quantity").value).toBe(quantity);
    expect(screen.getByLabelText<HTMLInputElement>("Ingredient 1 unit").value).toBe(unit);
    expect(screen.getByLabelText<HTMLInputElement>("Ingredient 1 name").value).toBe(name);
  },
);
