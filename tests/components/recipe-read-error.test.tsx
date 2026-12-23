import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import RouteError from "@/app/error";
import { DatabaseUnavailableError } from "@/lib/errors";

afterEach(cleanup);

test("the route failure screen offers a retry without showing database details", () => {
  const reset = vi.fn();
  render(<RouteError error={new DatabaseUnavailableError("private query text")} reset={reset} />);
  expect(screen.queryByText(/private query text|no recipes found/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(reset).toHaveBeenCalledTimes(1);
});
