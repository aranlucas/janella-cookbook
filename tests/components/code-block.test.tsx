import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CodeBlock } from "@/components/ai-elements/code-block";

// The real highlighter needs WebAssembly. This stand-in returns each line unchanged.

// oxlint-disable-next-line anti-slop/no-module-mocking -- the real highlighter needs WebAssembly that jsdom lacks
vi.mock("shiki", () => ({
  createHighlighter: () =>
    Promise.resolve({
      getLoadedLanguages: () => ["json"],
      codeToTokens: (code: string) => ({
        bg: "transparent",
        fg: "inherit",
        tokens: code.split("\n").map((line) => [{ content: line, offset: 0 }]),
      }),
    }),
}));

afterEach(cleanup);

test("two results with the same length and ends each show their own text", async () => {
  const ends = "x".repeat(120);
  const first = `${ends}{"price": 3.99}${ends}`;
  const second = `${ends}{"price": 4.99}${ends}`;
  const { container, unmount } = render(<CodeBlock code={first} language="json" />);
  await waitFor(() => expect(container.textContent).toContain("3.99"));
  unmount();

  const next = render(<CodeBlock code={second} language="json" />);
  await waitFor(() => expect(next.container.textContent).toContain("4.99"));
  expect(next.container.textContent).not.toContain("3.99");
});
