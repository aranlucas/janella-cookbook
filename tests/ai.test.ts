// @vitest-environment node

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { generateText, Output } from "ai";
import { z } from "zod";

describe("ZeroRouter integration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ZEROROUTER_API_KEY", "test-cookbook-key");
    // oxlint-disable-next-line unicorn/no-useless-undefined -- Vitest requires a value to unset an env var.
    vi.stubEnv("ZEROROUTER_BASE_URL", undefined);
    // Old deployment settings must never select the previous router or its models.
    vi.stubEnv("FREELLM_API_KEY", "old-router-key");
    vi.stubEnv("FREELLM_BASE_URL", "https://old-router.example/v1");
    vi.stubEnv("FREELLM_MODEL", "old-model");
    vi.stubEnv("FREELLM_RECIPE_MODEL", "old-model");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("sends chat to ZeroRouter with the dedicated key and auto routing", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        id: "test-chat",
        created: 1,
        model: "routed-model",
        choices: [
          { index: 0, message: { role: "assistant", content: "Hello" }, finish_reason: "stop" },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    );

    vi.stubGlobal("fetch", fetchMock);
    const { chatModel } = await import("@/lib/ai");
    const result = await generateText({ model: chatModel, prompt: "Hello", maxRetries: 0 });

    expect(result.text).toBe("Hello");
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe("https://router.lucasarango.space/v1/chat/completions");
    expect(new Headers(request?.headers).get("authorization")).toBe("Bearer test-cookbook-key");
    expect(new Headers(request?.headers).has("x-zerorouter-omit-trace")).toBe(false);

    expect(JSON.parse(z.string().parse(request?.body))).toMatchObject({ model: "auto" });
  });

  test("sends structured recipe output to the configured router with fast routing", async () => {
    vi.stubEnv("ZEROROUTER_BASE_URL", "https://router.example/v1");

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        id: "test-recipe",
        created: 1,
        model: "routed-model",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: '{"title":"Tomato soup"}' },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    );

    vi.stubGlobal("fetch", fetchMock);
    const { model } = await import("@/lib/ai");

    const result = await generateText({
      model,
      prompt: "Extract the recipe title",
      output: Output.object({ schema: z.object({ title: z.string() }) }),
      maxRetries: 0,
    });

    expect(result.output).toEqual({ title: "Tomato soup" });
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe("https://router.example/v1/chat/completions");

    expect(JSON.parse(z.string().parse(request?.body))).toMatchObject({
      model: "auto:fast",
      response_format: { type: "json_schema" },
    });
  });
});
