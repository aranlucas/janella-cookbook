// @vitest-environment node

import { afterEach, expect, test, vi } from "vitest";
import type { RecipeMcpServices } from "@/lib/recipe-mcp";
import type { RecipeSummary } from "@/lib/recipe-queries";
import type { RecipeWithRelations } from "@/types/recipe";
import type { JsonObject } from "@/types/json";
import { z } from "zod";

import { generateKeyPair, exportJWK, SignJWT } from "jose";

const { createRecipeTools } = await import("@/lib/recipe-mcp");

const keys = await generateKeyPair("RS256");
const ec = await generateKeyPair("ES256");
const ed = await generateKeyPair("EdDSA");
const rs384 = await generateKeyPair("RS384");

const jwks = await Promise.all(
  [keys, ec, ed, rs384].map(async (pair) => ({
    ...(await exportJWK(pair.publicKey)),
    alg: pair === rs384 ? "RS384" : pair === keys ? "RS256" : undefined,
  })),
);

const now = Math.floor(Date.now() / 1000);

function sign(overrides = {}, key = keys.privateKey, alg = "RS256") {
  return new SignJWT({
    iss: "https://auth.aranlucas.workers.dev/api/auth",
    aud: "https://cookbook.example/api/mcp",
    sub: "cook",
    client_id: "assistant",
    scope: "cookbook:access",
    iat: now,
    exp: now + 900,
    ...overrides,
  })
    .setProtectedHeader({ alg, typ: "at+jwt" })
    .sign(key);
}

const token = await sign();

function configure() {
  vi.stubEnv("BETTER_AUTH_URL", "https://cookbook.example");
  vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ keys: jwks })));
  vi.resetModules();
}

const timestamp = new Date("2026-01-01T00:00:00Z");

const publicRecipePayloadSchema = z.object({ recipe: z.record(z.string(), z.unknown()) });

const privateFields = { saveKey: "private-retry-key", embedding: [0.25] };

const recipe = {
  ...privateFields,
  id: "test-recipe",
  slug: "test-soup",
  title: "Test soup",
  description: "Test recipe",
  prepTime: 5,
  cookTime: 10,
  totalTime: 15,
  servings: null,
  difficulty: "MEDIUM",
  cuisine: null,
  course: "DINNER",
  sourceUrl: null,
  sourceType: "API",
  imageUrl: null,
  notes: null,
  rating: null,
  cookCount: 0,
  lastCooked: null,
  createdById: "member-1",
  createdBy: { id: "member-1", name: "Ana" },
  createdAt: timestamp,
  updatedAt: timestamp,
  searchText: "internal search projection",
  ingredients: [
    {
      id: "ingredient-1",
      recipeId: "test-recipe",
      quantity: null,
      unit: null,
      name: "Carrot",
      notes: null,
      group: null,
      sortOrder: 0,
    },
  ],
  instructions: [
    {
      id: "instruction-1",
      recipeId: "test-recipe",
      text: "Simmer",
      group: null,
      sortOrder: 0,
      duration: null,
      imageUrl: null,
    },
  ],
  tags: [],
  images: [],
} satisfies RecipeWithRelations;

const summary = {
  id: recipe.id,
  slug: recipe.slug,
  title: recipe.title,
  description: recipe.description,
  totalTime: recipe.totalTime,
  servings: recipe.servings,
  cuisine: recipe.cuisine,
  course: recipe.course,
  difficulty: recipe.difficulty,
  rating: recipe.rating,
  tags: [],
  createdBy: recipe.createdBy,
} satisfies RecipeSummary;

const input = {
  title: "Test soup",
  ingredients: [{ name: "Carrot" }],
  instructions: [{ text: "Simmer" }],
};

const listRecipes = vi.fn<RecipeMcpServices["listRecipes"]>(() =>
  Promise.resolve({
    recipes: [summary],
    total: 1,
    limit: 20,
    offset: 0,
    hasMore: false,
  }),
);

const getRecipeBySlug = vi.fn<RecipeMcpServices["getRecipeBySlug"]>(() => Promise.resolve(recipe));

const createRecipe = vi.fn<RecipeMcpServices["createRecipe"]>(() =>
  Promise.resolve({ success: true, data: recipe, slug: recipe.slug }),
);

const services: RecipeMcpServices = { listRecipes, getRecipeBySlug, createRecipe };

const tools = createRecipeTools(services);

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  listRecipes.mockResolvedValue({
    recipes: [summary],
    total: 1,
    limit: 20,
    offset: 0,
    hasMore: false,
  });
  getRecipeBySlug.mockResolvedValue(recipe);
  createRecipe.mockResolvedValue({ success: true, data: recipe, slug: recipe.slug });
});

test("tool definitions advertise which tools can write recipes", () => {
  expect(Object.keys(tools).toSorted()).toEqual(["add_recipe", "get_recipe", "list_recipes"]);
  expect(tools.list_recipes.config.annotations?.readOnlyHint).toBe(true);
  expect(tools.get_recipe.config.annotations?.readOnlyHint).toBe(true);
  expect(tools.add_recipe.config.annotations?.readOnlyHint).toBe(false);
});

test("listing passes validated filters to the shared query service and returns pagination", async () => {
  const parsed = tools.list_recipes.config.inputSchema.parse({
    query: "carrot",
    cuisine: "Italian",
    course: "DINNER",
    difficulty: "EASY",
    tag: "vegetarian",
    maxTime: 0,
    limit: 5,
    offset: 10,
  });

  const result = await tools.list_recipes.handler(parsed);

  expect(listRecipes).toHaveBeenCalledWith(parsed, "summary");
  expect(result.structuredContent).toEqual({
    recipes: [{ ...summary, path: "/recipe/test-soup" }],
    pagination: { total: 1, limit: 20, offset: 0, hasMore: false },
  });
});

test("get_recipe returns ordered content and keeps internal fields private", async () => {
  const result = await tools.get_recipe.handler(
    tools.get_recipe.config.inputSchema.parse({ slug: recipe.slug }),
  );

  expect(getRecipeBySlug).toHaveBeenCalledWith(recipe.slug);
  expect(result.structuredContent).toMatchObject({
    recipe: {
      slug: recipe.slug,
      ingredients: recipe.ingredients,
      instructions: recipe.instructions,
      createdAt: timestamp.toISOString(),
      sharedBy: "Ana",
    },
  });

  const encodedRecipe = result.content.find((item) => item.type === "text");

  expect(encodedRecipe?.type).toBe("text");

  if (encodedRecipe?.type !== "text") {
    throw new Error("Recipe tool response is missing its JSON text payload");
  }

  const parsedPayload = publicRecipePayloadSchema.parse(JSON.parse(encodedRecipe.text));

  expect(parsedPayload.recipe).not.toHaveProperty("searchText");
  expect(parsedPayload.recipe).not.toHaveProperty("embedding");
  expect(parsedPayload.recipe).not.toHaveProperty("saveKey");
});

test("add_recipe normalizes optional values, sets API provenance, and keeps the retry key", async () => {
  const saveKey = "b3c0f8e4-9d79-4bd3-83db-cdc581290fe8";

  const parsed = tools.add_recipe.config.inputSchema.parse({
    ...input,
    title: " Test soup ",
    prepTime: null,
    rating: null,
    saveKey,
  });

  const result = await tools.add_recipe.handler(parsed);

  expect(createRecipe).toHaveBeenCalledWith(
    {
      ...input,
      sourceType: "API",
      prepTime: undefined,
      cookTime: undefined,
      totalTime: undefined,
      rating: undefined,
    },
    saveKey,
  );
  const encodedRecipe = result.content.find((item) => item.type === "text");

  expect(encodedRecipe?.type).toBe("text");

  if (encodedRecipe?.type !== "text") {
    throw new Error("Recipe tool response is missing its JSON text payload");
  }

  const parsedPayload = publicRecipePayloadSchema.parse(JSON.parse(encodedRecipe.text));

  expect(parsedPayload.recipe).not.toHaveProperty("saveKey");
});

test("tool schemas reject out-of-range and incomplete inputs", () => {
  const invalidArguments = [
    tools.list_recipes.config.inputSchema.safeParse({ limit: 101 }),
    tools.list_recipes.config.inputSchema.safeParse({ offset: -1 }),
    tools.get_recipe.config.inputSchema.safeParse({ slug: " " }),
    tools.add_recipe.config.inputSchema.safeParse({ ...input, ingredients: [] }),
    tools.add_recipe.config.inputSchema.safeParse({ ...input, rating: 2.5 }),
  ];

  expect(invalidArguments.every((result) => !result.success)).toBe(true);
});

test("missing recipes and database errors are returned as sanitized tool errors", async () => {
  getRecipeBySlug.mockResolvedValue(null);

  const missing = await tools.get_recipe.handler(
    tools.get_recipe.config.inputSchema.parse({ slug: "missing" }),
  );

  expect(missing.isError).toBe(true);
  expect(missing.structuredContent).toMatchObject({ code: "RECIPE_NOT_FOUND" });

  vi.spyOn(console, "error").mockImplementation(() => {});
  listRecipes.mockRejectedValue(new Error("private database connection details"));
  const failed = await tools.list_recipes.handler(tools.list_recipes.config.inputSchema.parse({}));

  expect(failed.isError).toBe(true);
  expect(failed.structuredContent).toMatchObject({
    error: "Could not access recipes. Please retry.",
  });
  expect(JSON.stringify(failed)).not.toContain("private database connection details");
});

function request(
  method: string,
  params: JsonObject,
  authorization: string | null = `Bearer ${token}`,
) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": "2025-06-18",
  });

  if (authorization !== null) {
    headers.set("Authorization", authorization);
  }

  return new Request("https://cookbook.example/api/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

function checkCors(response: Response) {
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(response.headers.get("Access-Control-Expose-Headers")).toContain("WWW-Authenticate");
}

test("browser preflight allows MCP bearer requests without credentials", async () => {
  const { OPTIONS } = await import("@/app/api/mcp/route");
  const response = OPTIONS();
  expect(response.status).toBe(204);
  checkCors(response);
  expect(response.headers.get("Access-Control-Allow-Methods")).toContain("POST");

  for (const header of [
    "Authorization",
    "Content-Type",
    "MCP-Protocol-Version",
    "Mcp-Session-Id",
    "Last-Event-ID",
  ]) {
    expect(response.headers.get("Access-Control-Allow-Headers")).toContain(header);
  }
});

test.each([
  ["ES256", "Bearer " + (await sign({}, ec.privateKey, "ES256")), 401],
  ["EdDSA", "Bearer " + (await sign({}, ed.privateKey, "EdDSA")), 401],
  ["RS384", "Bearer " + (await sign({}, rs384.privateKey, "RS384")), 401],
  ["absent", null, 401],
  ["basic", "Basic token", 401],
  ["legacy", "Bearer previous", 401],
  ["issuer", "Bearer " + (await sign({ iss: "other" })), 401],
  ["audience", "Bearer " + (await sign({ aud: "other" })), 401],
  ["expired", "Bearer " + (await sign({ exp: now - 300 })), 401],
  ["scope", "Bearer " + (await sign({ scope: "openid" })), 403],
  ["signature", "Bearer " + (await sign({}, (await generateKeyPair("RS256")).privateKey)), 401],
] as const)("rejects invalid MCP credentials (%s)", async (_, authorization, status) => {
  configure();
  const { POST } = await import("@/app/api/mcp/route");
  const response = await POST(request("tools/list", {}, authorization));
  expect(response.status).toBe(status);
  checkCors(response);
  expect(response.headers.get("WWW-Authenticate")).toContain(
    "https://cookbook.example/.well-known/oauth-protected-resource/api/mcp",
  );
});

test("the endpoint fails closed even with a client token when its canonical origin is missing", async () => {
  vi.stubEnv("BETTER_AUTH_URL", "");
  vi.resetModules();

  const { POST } = await import("@/app/api/mcp/route");

  const response = await POST(request("tools/list", {}));
  expect(response.status).toBe(503);
  expect(response.headers.has("WWW-Authenticate")).toBe(false);
});

test("the current bearer token can initialize an MCP connection", async () => {
  configure();

  const { POST } = await import("@/app/api/mcp/route");

  const response = await POST(
    request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test-client", version: "1.0.0" },
    }),
  );

  checkCors(response);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('"name":"janella-cookbook"');
});

test("stateless GET returns 405 after authentication", async () => {
  configure();

  const { GET } = await import("@/app/api/mcp/route");

  const response = await GET(
    new Request("https://cookbook.example/api/mcp", {
      headers: { Authorization: `Bearer ${token}`, "MCP-Protocol-Version": "2025-06-18" },
    }),
  );

  expect(response.status).toBe(405);
});

test("MCP discovery identifies the canonical audience and shared issuer", async () => {
  configure();
  const { GET } = await import("@/app/.well-known/oauth-protected-resource/api/mcp/route");
  expect(await GET().json()).toMatchObject({
    resource: "https://cookbook.example/api/mcp",
    authorization_servers: ["https://auth.aranlucas.workers.dev/api/auth"],
    scopes_supported: ["cookbook:access"],
  });
});
