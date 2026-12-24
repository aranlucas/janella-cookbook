// @vitest-environment node

import { dynamicTool, jsonSchema } from "ai";
import { expect, test, vi } from "vitest";
import { tolerateNullArguments } from "@/lib/mcp-arguments";
import type { JsonObject } from "@/types/json";

async function argumentsReceived(input: JsonObject) {
  const execute = vi.fn(() => Promise.resolve("ok"));

  const { shop } = await tolerateNullArguments({
    shop: dynamicTool({
      description: "Shop",
      inputSchema: jsonSchema({
        type: "object",
        required: ["store"],
        properties: {
          store: { type: "string" },
          listId: { type: "string" },
          householdId: { anyOf: [{ type: "string" }, { type: "null" }] },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["quantity"],
              properties: { quantity: { type: "number" }, upc: { type: "string" } },
            },
          },
        },
      }),
      execute,
    }),
  });

  await shop?.execute?.(input, { toolCallId: "call", messages: [], context: undefined });

  return execute.mock.calls;
}

test("optional arguments a tool can't take as null are left out, including inside lists", async () => {
  const [call] = await argumentsReceived({
    store: "s1",
    listId: null,
    items: [{ quantity: 1, upc: null }],
  });

  expect(call).toEqual([{ store: "s1", items: [{ quantity: 1 }] }, expect.anything()]);
});

test("nulls that carry meaning or that the server must reject still reach it", async () => {
  const [call] = await argumentsReceived({ store: null, householdId: null, unknown: null });

  expect(call).toEqual([{ store: null, householdId: null, unknown: null }, expect.anything()]);
});
