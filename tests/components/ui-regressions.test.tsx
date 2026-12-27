import { cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { toast } from "sonner";
import { AddToShoppingListButton } from "@/components/shopping/add-to-shopping-list-button";
import { ShoppingListDrawer } from "@/components/shopping/shopping-list-drawer";
import { SessionContext, type SessionContextValue } from "@/components/providers/session-context";
import { RecipeImage } from "@/components/ui/recipe-image";
import { RecipeScaleProvider } from "@/components/recipe/recipe-scale-provider";
import { ServingsControl } from "@/components/recipe/servings-control";
import { SearchBar } from "@/components/search/search-bar";
import { SearchDiscovery } from "@/components/search/search-discovery";
import { VoiceInput } from "@/components/chatbot/voice-input";
import { useDatabaseRetry } from "@/hooks/use-database-retry";

let search = "";

// oxlint-disable-next-line anti-slop/no-module-mocking -- the router and address are the inputs under test
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

// oxlint-disable-next-line anti-slop/no-module-mocking -- the toast is the only observable output
vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

beforeEach(() => {
  search = "";
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  Reflect.deleteProperty(window, "webkitSpeechRecognition");
});

function sessionValue(items: SessionContextValue["items"]): SessionContextValue {
  return {
    items,
    add: vi.fn(),
    remove: vi.fn(),
    toggle: vi.fn(),
    clear: vi.fn(),
    clearChecked: vi.fn(),
    count: items.length,
  };
}

const item = (recipeTitle: string) => ({
  id: recipeTitle,
  name: "flour",
  recipeTitle,
  checked: false,
  addedAt: 1,
});

test("leaving the chat while dictating does not show a voice error", () => {
  class FakeRecognition extends EventTarget {
    continuous = false;
    interimResults = false;
    lang = "";
    onresult = null;
    onerror = null;
    onend = null;
    onstart = null;
    start = vi.fn();
    stop = vi.fn();
    // A browser reports abort() as an "aborted" error event.
    abort = vi.fn(() => {
      this.dispatchEvent(Object.assign(new Event("error"), { error: "aborted" }));
    });
  }

  Object.defineProperty(window, "webkitSpeechRecognition", {
    configurable: true,
    value: FakeRecognition,
  });
  vi.spyOn(console, "error").mockImplementation(() => {});

  const { unmount } = render(<VoiceInput onTranscript={vi.fn()} />);
  unmount();

  expect(toast.error).not.toHaveBeenCalled();
});

test("a recipe titled 'constructor' is listed in the shopping drawer", () => {
  render(
    <SessionContext.Provider value={sessionValue([item("constructor"), item("Soup")])}>
      <ShoppingListDrawer />
    </SessionContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Shopping list" }));

  expect(screen.getByRole("heading", { name: "constructor" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Soup" })).toBeTruthy();
});

test.each([
  [1, "Added 1 ingredient to shopping list"],
  [2, "Added 2 ingredients to shopping list"],
])("adding %d ingredient(s) reads correctly", (count, message) => {
  const ingredients = Array.from({ length: count }, (_, index) => ({
    id: String(index),
    recipeId: "recipe",
    name: `item ${index}`,
    quantity: null,
    unit: null,
    notes: null,
    group: null,
    sortOrder: index,
  }));

  render(
    <SessionContext.Provider value={sessionValue([])}>
      <RecipeScaleProvider servings={null}>
        <AddToShoppingListButton ingredients={ingredients} recipeTitle="Soup" recipeSlug="soup" />
      </RecipeScaleProvider>
    </SessionContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add to Shopping List" }));

  expect(toast.success).toHaveBeenCalledWith(message);
});

test("the search box follows the address when only the query changes", () => {
  search = "q=soup";
  const { rerender } = render(<SearchBar />);
  const box = screen.getByRole<HTMLInputElement>("searchbox");
  expect(box.value).toBe("soup");

  // Next.js keeps the bar mounted when a suggestion link changes only ?q=.
  search = "q=vegetarian pasta";
  rerender(<SearchBar />);
  expect(box.value).toBe("vegetarian pasta");

  // Typing is not overwritten by a re-render with the same address.
  fireEvent.change(box, { target: { value: "vegetarian pasta bake" } });
  rerender(<SearchBar />);
  expect(box.value).toBe("vegetarian pasta bake");
});

test("recent searches do not change the first client render, so hydration matches the server", async () => {
  localStorage.setItem("janella_recent_searches", JSON.stringify(["lentil soup"]));
  // The server has no browser storage, so its HTML has no Recent row.
  const serverHtml = renderToString(<SearchDiscovery />);
  expect(serverHtml).not.toContain("lentil soup");

  const container = document.createElement("div");
  container.innerHTML = serverHtml;
  document.body.append(container);
  const errors: unknown[] = [];

  await act(async () => {
    hydrateRoot(container, <SearchDiscovery />, { onRecoverableError: (e) => errors.push(e) });
    await Promise.resolve();
  });

  expect(errors).toEqual([]);
  expect(container.textContent).toContain("lentil soup");
  container.remove();
});

test("servings above the limit are flagged and cannot be stepped past it", () => {
  render(
    <RecipeScaleProvider servings="4 servings">
      <ServingsControl />
    </RecipeScaleProvider>,
  );
  const input = screen.getByRole<HTMLInputElement>("spinbutton", { name: "Servings" });

  fireEvent.change(input, { target: { value: "1000" } });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "More servings" }).disabled).toBe(
    true,
  );

  fireEvent.change(input, { target: { value: "1001" } });
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText(/Enter between 1 and 1000 servings/)).toBeTruthy();
});

// Production builds send the browser only a digest, never the message.
interface ErrorFields {
  readonly message: string;
  readonly digest?: string;
}

const hashedMessage = "An error occurred in the Server Components render.";

type RetryCase = readonly [string, ErrorFields, boolean];

test.each<RetryCase>([
  ["a digest set by the server", { message: hashedMessage, digest: "DATABASE_UNAVAILABLE" }, true],
  ["a message that names the wake-up", { message: "Database is starting up" }, true],
  ["an unrelated hashed error", { message: hashedMessage, digest: "1234567890" }, false],
])("the retry hook recognises %s", (_name, fields, wakingUp) => {
  const error = Object.assign(new Error(fields.message), { digest: fields.digest });

  const { result } = renderHook(() => useDatabaseRetry(error, vi.fn()));

  expect(result.current.wakingUp).toBe(wakingUp);
});

test("a failed image falls back once and a replacement URL gets a fresh attempt", async () => {
  vi.useFakeTimers();

  try {
    const { rerender } = render(
      <RecipeImage src="http://example.test/first.jpg" alt="First dish" fallbackEmoji="🍝" />,
    );

    const image = screen.getByRole("img", { name: "First dish" });
    expect(decodeURIComponent(image.getAttribute("src") ?? "")).toContain(
      "https://example.test/first.jpg",
    );
    fireEvent.error(image);
    expect(screen.getByText("🍝")).toBeDefined();

    rerender(<RecipeImage src="//example.test/second.jpg" alt="Next dish" fallbackEmoji="🍞" />);
    const nextImage = screen.getByRole("img", { name: "Next dish" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(screen.getByText("🍞")).toBeDefined();
    expect(nextImage.isConnected).toBe(false);

    rerender(<RecipeImage src="https://example.test/last.jpg" alt="Loaded dish" />);
    const loadedImage = screen.getByRole("img", { name: "Loaded dish" });

    fireEvent.load(loadedImage);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(screen.getByRole("img", { name: "Loaded dish" })).toBe(loadedImage);
  } finally {
    vi.useRealTimers();
  }
});
