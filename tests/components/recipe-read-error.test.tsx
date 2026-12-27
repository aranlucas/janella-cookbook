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
  render(<RouteError error={new Error("private query text")} reset={reset} />);
  expect(screen.queryByText(/private query text|no recipes found/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(reset).toHaveBeenCalledTimes(1);
});

// A production browser gets only the digest of a server error, never its message.
test("a waking database is recognised from the digest alone and retried", () => {
  const reset = vi.fn();

  const error = Object.assign(new Error("An error occurred in the Server Components render."), {
    digest: new DatabaseUnavailableError().digest,
  });

  render(<RouteError error={error} reset={reset} />);

  expect(screen.getByText("Waking up the kitchen")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Retry now" }));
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
