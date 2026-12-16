// @vitest-environment node

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as session from "@/lib/session";
import { POST as chat } from "@/app/api/chat/route";
import { POST as nutrition } from "@/app/api/nutrition/route";
import { AI_REQUEST_LIMITS } from "@/lib/validations";

beforeEach(() => {
  vi.spyOn(session, "getViewer").mockResolvedValue({
    id: "member",
    name: "Member",
    role: "member",
  });
  // Neither the grocery MCP server nor a model may be contacted for a refused request.
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockRejectedValue(new Error("No outbound requests in this test")),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function post(body: string) {
  return new Request("http://localhost/api", { method: "POST", body });
}

test("an over-long conversation is refused before the assistant connects to anything", async () => {
  const messages = Array.from({ length: AI_REQUEST_LIMITS.chatMessages + 1 }, (_, index) => ({
    id: `q${index}`,
    role: "user",
    parts: [{ type: "text", text: "Hi" }],
  }));

  const response = await chat(post(JSON.stringify({ messages })));

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: {
      code: "VALIDATION_ERROR",
      details: {
        fields: {
          messages: ["This conversation is too long. Reload the page to start a new chat."],
        },
      },
    },
  });
  expect(fetch).not.toHaveBeenCalled();
});

test("an oversized recipe is refused before an estimate is requested", async () => {
  const response = await nutrition(
    post(
      JSON.stringify({
        title: "Bread",
        ingredients: [{ name: "a".repeat(AI_REQUEST_LIMITS.nutritionIngredientChars + 1) }],
      }),
    ),
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: {
      code: "VALIDATION_ERROR",
      details: {
        fields: { ingredients: ["This recipe has too many ingredients to estimate at once"] },
      },
    },
  });
  expect(fetch).not.toHaveBeenCalled();
});
