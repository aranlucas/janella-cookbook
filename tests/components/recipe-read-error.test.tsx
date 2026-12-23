import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { RecipeListError } from "@/components/recipe/recipe-list-error";
import RouteError from "@/app/error";
import { DatabaseUnavailableError } from "@/lib/errors";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the route failure screen offers a retry without showing database details", () => {
  const reset = vi.fn();
  render(<RouteError error={new DatabaseUnavailableError("private query text")} reset={reset} />);
  expect(screen.queryByText(/private query text|no recipes found/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(reset).toHaveBeenCalledTimes(1);
});

test("the inline failure offers a fresh read of the current page", () => {
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  render(<RecipeListError />);
  expect(screen.getByRole("alert").textContent).toContain("Recipes couldn’t load");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(reload).toHaveBeenCalledTimes(1);
});
