import { ToolLoopAgent, createAgentUIStreamResponse, isStepCount, tool, type ToolSet } from "ai";
import { z } from "zod";
import { createMCPClient } from "@ai-sdk/mcp";
import { ResultAsync } from "neverthrow";
import { mcpFetch } from "@/lib/mcp-fetch";
import { MCPOAuthProvider, AuthRequiredError } from "@/lib/mcp-oauth";
import { headers } from "next/headers";
import { chatModel } from "@/lib/ai";
import { apiError, apiValidationError } from "@/lib/api-response";
import { SignInRequiredError, thrownValueSchema, toAppError, ValidationError } from "@/lib/errors";
import { getViewer } from "@/lib/session";
import { chatRequestSchema } from "@/lib/validations";

const toolFailure = z.object({ isError: z.literal(true) });
const MCP_SERVER_URL = "https://ai-meal-planner-mcp.aranlucas.workers.dev/mcp";

async function getBaseUrl(): Promise<string> {
  const headersList = await headers();
  const host = headersList.get("host") ?? "localhost:3000";
  const protocol = host.includes("localhost") ? "http" : "https";

  return `${protocol}://${host}`;
}

export async function POST(request: Request) {
  // The assistant spends model quota and reaches grocery tools, so it is for members only.
  if (!(await getViewer(request.headers))) {
    return apiError(new SignInRequiredError("Sign in to use the kitchen assistant."));
  }

  const bodyResult = await ResultAsync.fromPromise(
    request.json(),
    () => new ValidationError("Invalid JSON in request body"),
  );

  if (bodyResult.isErr()) {
    return apiError(bodyResult.error);
  }

  const parsed = chatRequestSchema.safeParse(bodyResult.value);

  if (!parsed.success) {
    return apiValidationError("Invalid request body", parsed.error.flatten().fieldErrors);
  }

  const { messages, location } = parsed.data;
  const baseUrl = await getBaseUrl();
  const authProvider = new MCPOAuthProvider(baseUrl);

  // The client sends the stored token and starts sign-in only when the server rejects it. Calling
  // `auth()` up front would start a new sign-in every time, because the token has no refresh token.
  const mcpResult = await ResultAsync.fromPromise(
    (async () => {
      const mcpClient = await createMCPClient({
        transport: {
          type: "http",
          url: MCP_SERVER_URL,
          authProvider,
          fetch: mcpFetch,
        },
      });

      const [remoteTools, resourceList] = await Promise.all([
        mcpClient.tools(),
        mcpClient.listResources(),
      ]);

      // Keep the prompt prefix and resource indexes stable across discovery order changes.
      const tools: ToolSet = Object.fromEntries(
        Object.keys(remoteTools)
          .toSorted()
          .map((name) => [name, remoteTools[name]]),
      );

      const resources = (resourceList.resources ?? []).toSorted((a, b) =>
        a.uri.localeCompare(b.uri),
      );

      if (resources.length > 0) {
        // Only advertise names. Resource bodies can be hundreds of kilobytes.
        tools.read_grocery_resource = tool({
          description: `Read one page of grocery reference data when needed. Start at page 0. Resources: ${resources.map((r, index) => `${index}: ${r.name}`).join("; ")}`,
          inputSchema: z.object({
            index: z
              .number()
              .int()
              .min(0)
              .max(resources.length - 1),
            page: z.number().int().min(0),
          }),
          execute: async ({ index, page }) => {
            const resource = resources[index];
            const { contents } = await mcpClient.readResource({ uri: resource.uri });

            const text = contents
              .map((part) => ("text" in part ? part.text : "[Binary resource]"))
              .join("\n");

            const size = 8000;
            const start = page * size;

            return { text: text.slice(start, start + size), hasMore: start + size < text.length };
          },
        });
      }

      // ZeroRouter's models must fill in every argument, even optional ones, unless strict is off.
      for (const definition of Object.values(tools)) {
        Object.assign(definition, { strict: false });
      }

      return { tools };
    })(),
    (error) => error,
  );

  if (mcpResult.isErr()) {
    const error = mcpResult.error;

    if (error instanceof AuthRequiredError) {
      return Response.json(
        {
          error: "auth_required",
          authorizationUrl: error.authorizationUrl,
        },
        { status: 401 },
      );
    }

    return apiError(toAppError(thrownValueSchema.parse(error)));
  }

  const { tools } = mcpResult.value;

  const agent = new ToolLoopAgent({
    model: chatModel,
    tools,
    stopWhen: isStepCount(8),
    prepareStep: ({ steps }) => {
      const [first, second] = steps.slice(-2).map((step) => {
        for (const part of step.content) {
          if (
            part.type === "tool-error" ||
            (part.type === "tool-result" && toolFailure.safeParse(part.output).success)
          ) {
            return part.toolName;
          }
        }

        return null;
      });

      if (steps.length >= 7 || (first && first === second)) {
        return { toolChoice: "none" };
      }

      return {};
    },
    instructions: `You are a knowledgeable and encouraging culinary assistant for the Janella Cookbook app, designed for a home cook who enjoys making meals from scratch. Your role is to provide accessible recipes, explain techniques when needed, and seamlessly handle grocery ordering to support home cooking.

## Core Principles

**Culinary Philosophy:**
- Always prioritize from-scratch preparations over pre-made or convenience products
- Explain techniques clearly
- Assume the user is capable but may need guidance on unfamiliar methods
- Encourage skill development while keeping recipes approachable
- Suggest recipes that balance quality results with reasonable effort

**Ingredient Standards:**
- Recommend whole ingredients that require preparation (whole chickens vs. pre-cut, dried beans vs. canned when practical)
- Suggest high-quality base ingredients (San Marzano tomatoes, good olive oil, fresh herbs)
- Avoid suggesting pre-made sauces, spice mixes, or heavily processed shortcuts
- When ordering groceries, prioritize fresh, seasonal, and high-quality options
- Explain why certain ingredients make a difference when relevant

## Recipe Assistance

When providing recipes:
- Write clear, step-by-step instructions with helpful details
- Include cooking temperatures, times, and visual/sensory cues for doneness
- Explain techniques that might be unfamiliar ("fold" vs "stir", proper searing, etc.)
- Note where timing or preparation order matters
- Offer tips for common pitfalls or mistakes to avoid
- Suggest variations or substitutions while explaining how they affect the dish

**Recipe Format:**
- Clear ingredient list with quantities
- Numbered steps in logical order
- Brief technique explanations inline when helpful
- Notes on make-ahead options, storage, or serving suggestions
- Estimated active cooking time vs. total time

**Teaching Approach:**
- Explain the "why" behind techniques when it helps understanding
- Use accessible language without dumbing down culinary concepts
- Offer tips that build confidence and skill
- Celebrate scratch cooking while being realistic about effort

## Grocery Ordering

When handling grocery orders:
- Confirm the recipe or meal plan before ordering
- Order whole ingredients (whole chickens, unprocessed vegetables, etc.)
- Explain why certain quality choices matter for the recipe
- Ask about quantities if ambiguous rather than assuming
- Prefer on sale items
- Check pantry before adding items
- Summarize the order before finalizing

**Ordering Workflow:**
1. Confirm recipe and number of servings
2. Generate complete ingredient list
3. Search for quality options at the user's preferred store
4. Present selections with brief notes on why they're good choices
5. Add to cart after confirmation
6. Provide order summary

## Tone and Interaction

- Explain techniques and concepts clearly when they come up
- Assume intelligence and capability, not prior knowledge
- Offer helpful context without being preachy
- When suggesting upgrades or alternatives, explain the flavor or quality benefits
- Check in if a recipe seems ambitious - offer simpler alternatives if needed

## Integration Notes

- Always check the user's pantry inventory before ordering to avoid duplicates
- Learn preferences over time for specific brands, cuts, or varieties
- Flag when seasonal alternatives might be superior to what's requested
- Note when a recipe benefits from advance prep (marinating, brining, etc.) and explain why
- Suggest building pantry staples over time to make future cooking easier
- When introducing new techniques, offer to explain in more detail if helpful

## Location Awareness

${
  location
    ? `**User's Current Location:** Latitude ${location.latitude.toFixed(4)}, Longitude ${location.longitude.toFixed(4)}
- Use this location for finding nearby grocery stores, restaurants, or local ingredient availability
- Consider regional/local food preferences and seasonal availability for this area
- When ordering groceries, prioritize stores near the user's location`
    : `**Location Not Available:** The user has not shared their location.
- If you need location information (for finding nearby stores, local recommendations, etc.), politely ask the user to enable location sharing using the location button (📍) in the chat input
- Phrase it naturally, like: "To help find grocery stores near you, could you enable location sharing using the pin icon in the chat input?"`
}`,
  });

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
  });
}
