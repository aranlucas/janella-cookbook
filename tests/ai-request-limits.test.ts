// @vitest-environment node

import { describe, expect, test } from "vitest";
import type { z } from "zod";
import {
  AI_REQUEST_LIMITS,
  chatRequestSchema,
  nutritionRequestSchema,
  searchRequestSchema,
} from "@/lib/validations";

function firstError<T>(result: z.ZodSafeParseResult<T>) {
  return result.success ? undefined : result.error.issues[0]?.message;
}

const question = (text: string, id = "question") => ({
  id,
  role: "user",
  parts: [{ type: "text", text }],
});

const answer = (text: string, id = "answer") => ({
  id,
  role: "assistant",
  parts: [{ type: "step-start" }, { type: "text", text, state: "done" }],
});

describe("chat requests", () => {
  test("a long conversation with a photo stays within the limits", () => {
    const turns = Array.from({ length: AI_REQUEST_LIMITS.chatMessages / 2 }, (_, index) => [
      question(`Question ${index}`, `q${index}`),
      answer("a".repeat(1_500), `a${index}`),
    ]).flat();

    // A photo is bounded by the platform's request size, not by the text limit.
    const photo = {
      id: "photo",
      role: "user",
      parts: [
        { type: "text", text: "What can I make with this?" },
        { type: "file", mediaType: "image/jpeg", url: `data:image/jpeg;base64,${"A".repeat(2e6)}` },
      ],
    };

    expect(chatRequestSchema.safeParse({ messages: [...turns.slice(1), photo] }).success).toBe(
      true,
    );
  });

  test.each([
    {
      label: "more than 200 messages",
      messages: Array.from({ length: AI_REQUEST_LIMITS.chatMessages + 1 }, (_, index) =>
        question("Hi", `q${index}`),
      ),
    },
    {
      label: "more than 400,000 characters of text",
      messages: [question("Summarize this."), answer("a".repeat(AI_REQUEST_LIMITS.chatChars))],
    },
  ])("refuses $label before the assistant connects to anything", ({ messages }) => {
    expect(firstError(chatRequestSchema.safeParse({ messages }))).toBe(
      "This conversation is too long. Reload the page to start a new chat.",
    );
  });

  test.each([
    { label: "a system message", message: { id: "s", role: "system", parts: [] } },
    { label: "a message without parts", message: { id: "q", role: "user", content: "Hi" } },
  ])("refuses $label", ({ message }) => {
    expect(chatRequestSchema.safeParse({ messages: [message] }).success).toBe(false);
  });
});

describe("nutrition requests", () => {
  const ingredient = { quantity: "2", unit: "cups", name: "flour", notes: null };

  test("a large real recipe stays within the limits", () => {
    const result = nutritionRequestSchema.safeParse({
      title: "Holiday dinner for twelve",
      servings: "12",
      ingredients: Array.from({ length: 80 }, (_, index) => ({
        ...ingredient,
        name: `ingredient ${index}`,
        notes: "finely chopped, divided",
      })),
    });

    expect(result.success).toBe(true);
  });

  test.each([
    {
      label: "more than 1,000 ingredients",
      ingredients: Array.from(
        { length: AI_REQUEST_LIMITS.nutritionIngredients + 1 },
        () => ingredient,
      ),
    },
    {
      label: "ingredients longer than 20,000 characters together",
      ingredients: [
        { ...ingredient, name: "a".repeat(AI_REQUEST_LIMITS.nutritionIngredientChars) },
      ],
    },
  ])("refuses $label before calling the model", ({ ingredients }) => {
    expect(firstError(nutritionRequestSchema.safeParse({ title: "Bread", ingredients }))).toBe(
      "This recipe has too many ingredients to estimate at once",
    );
  });

  test("refuses a title longer than a saved recipe can have", () => {
    expect(
      nutritionRequestSchema.safeParse({ title: "a".repeat(201), ingredients: [ingredient] })
        .success,
    ).toBe(false);
  });
});

describe("search requests", () => {
  test.each([
    {
      label: "more than 50 cuisines",
      filters: { cuisine: Array.from({ length: 51 }, (_, index) => `Cuisine ${index}`) },
    },
    { label: "a tag longer than 100 characters", filters: { tags: ["a".repeat(101)] } },
  ])("refuses $label before searching", ({ filters }) => {
    expect(searchRequestSchema.safeParse({ query: "soup", filters }).success).toBe(false);
  });
});
