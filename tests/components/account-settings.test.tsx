import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

const updateUser = vi.hoisted(() => vi.fn());

// oxlint-disable-next-line anti-slop/no-module-mocking -- the auth client is an external network boundary
vi.mock("@/lib/auth-client", () => ({ authClient: { updateUser } }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- sign-out is outside this behavior and needs the auth client
vi.mock("@/hooks/use-account", () => ({ useSignOut: () => vi.fn() }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- framework router hooks have no injectable test boundary
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- the toast is outside this behavior
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { AccountSettings } = await import("@/components/auth/account-settings");

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("a network failure while saving a name shows the save error and keeps the form", async () => {
  updateUser.mockRejectedValue(new TypeError("Failed to fetch"));
  render(<AccountSettings name="Ana" email="ana@example.test" />);

  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ana B" } });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not save your name. Try again.",
  );
  expect(screen.getByLabelText("Name")).toHaveProperty("value", "Ana B");
});
