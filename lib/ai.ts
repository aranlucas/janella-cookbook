import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { env } from "./env";

// Use ZeroRouter's Chat Completions endpoint for chat and structured output.
const zerorouter = createOpenAICompatible({
  name: "zerorouter",
  apiKey: env.ZEROROUTER_API_KEY,
  baseURL: env.ZEROROUTER_BASE_URL,
  // ZeroRouter stores whole requests by default, including photos and pasted recipes.
  headers: { "x-zerorouter-omit-trace": "1" },
  supportsStructuredOutputs: true,
});

export const chatModel = zerorouter.chatModel("auto");

// Recipe extraction prioritizes speed.
export const model = zerorouter.chatModel("auto:fast");

export const embeddingModel = zerorouter.embeddingModel(env.ZEROROUTER_EMBEDDING_MODEL);
