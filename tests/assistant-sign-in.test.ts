// @vitest-environment node

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { POST as chat } from "@/app/api/chat/route";
import * as mcp from "@/lib/mcp-fetch";
import * as session from "@/lib/session";

// next/headers only works inside a Next.js request, so the route needs a stand-in for its cookies.
// oxlint-disable-next-line anti-slop/no-module-mocking
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers({ host: "cookbook.example.test" })),
  cookies: () => Promise.resolve(cookieJar),
}));

interface StoredCookie {
  value: string;
}

const cookieJar = vi.hoisted(() => new Map<string, StoredCookie>());

const MCP_ORIGIN = "https://ai-meal-planner-mcp.aranlucas.workers.dev";
const ISSUER = "https://auth.example.test";

const signInSchema = z.object({ error: z.string(), authorizationUrl: z.url() });

const discovery = new Map([
  [
    `${MCP_ORIGIN}/.well-known/oauth-protected-resource/mcp`,
    JSON.stringify({ resource: `${MCP_ORIGIN}/mcp`, authorization_servers: [ISSUER] }),
  ],
  [
    `${ISSUER}/.well-known/oauth-authorization-server`,
    JSON.stringify({
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`,
      token_endpoint: `${ISSUER}/token`,
      registration_endpoint: `${ISSUER}/register`,
      response_types_supported: ["code"],
      code_challenge_methods_supported: ["S256"],
    }),
  ],
  [
    `${ISSUER}/register`,
    JSON.stringify({
      client_id: "cookbook-client",
      redirect_uris: ["https://cookbook.example.test/callback"],
    }),
  ],
]);

beforeEach(() => {
  vi.spyOn(session, "getViewer").mockResolvedValue({
    id: "member",
    name: "Member",
    role: "member",
  });
  vi.spyOn(mcp, "mcpFetch").mockImplementation((input, init) => {
    const request = new Request(input, init);

    if (request.url === `${MCP_ORIGIN}/mcp`) {
      return groceryServer(request);
    }

    const body = discovery.get(request.url);

    return Promise.resolve(new Response(body, { status: body ? 200 : 404 }));
  });
});

afterEach(() => {
  cookieJar.clear();
  vi.restoreAllMocks();
});

const rpcSchema = z.object({ id: z.number().optional(), method: z.string() });

const results = new Map<string, unknown>([
  [
    "initialize",
    {
      protocolVersion: "2025-11-25",
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "grocery", version: "1" },
    },
  ],
  [
    "tools/list",
    {
      tools: [
        {
          name: "get_shopping_list",
          inputSchema: { type: "object", properties: { listId: { type: "string" } } },
        },
      ],
    },
  ],
  ["resources/list", { resources: [] }],
]);

async function groceryServer(request: Request): Promise<Response> {
  if (request.headers.get("authorization") !== "Bearer granted") {
    return new Response(null, { status: 401 });
  }

  if (request.method !== "POST") {
    return new Response(null, { status: 405 });
  }

  const { id, method } = rpcSchema.parse(await request.json());

  if (id === undefined) {
    return new Response(null, { status: 202 });
  }

  return Response.json(
    results.has(method)
      ? { jsonrpc: "2.0", id, result: results.get(method) }
      : { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } },
  );
}

function storeToken(accessToken: string) {
  cookieJar.set("mcp_tokens", {
    value: JSON.stringify({ access_token: accessToken, token_type: "Bearer", expires_in: 900 }),
  });
}

function ask() {
  return chat(
    new Request("https://cookbook.example.test/api/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: [{ id: "q1", role: "user", parts: [{ type: "text", text: "Hi" }] }],
      }),
    }),
  );
}

test("the assistant asks for grocery sign-in when the authorization server is on another origin", async () => {
  const response = await ask();

  expect(response.status).toBe(401);

  const { error, authorizationUrl } = signInSchema.parse(await response.json());
  expect(error).toBe("auth_required");
  expect(new URL(authorizationUrl).origin).toBe(ISSUER);
});

test("the assistant answers with a granted token instead of asking for sign-in again", async () => {
  storeToken("granted");

  expect((await ask()).status).toBe(200);
});

test("the assistant asks for sign-in again when the grocery server rejects the stored token", async () => {
  storeToken("revoked");

  const response = await ask();

  expect(response.status).toBe(401);
  expect(signInSchema.parse(await response.json()).error).toBe("auth_required");
});

test("the assistant lets the model leave out optional tool arguments", async () => {
  storeToken("granted");

  const gateway = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("data: [DONE]\n\n", { status: 200 }));

  await (await ask()).text();

  const [input, init] = gateway.mock.calls[0] ?? [];
  const sent: unknown = await new Request(input ?? "https://unsent.example.test", init).json();

  // Without this the gateway makes every argument required, and the model invents values.
  expect(sent).toMatchObject({
    tools: [{ function: { name: "get_shopping_list", strict: false } }],
  });
});

test("a greeting advertises grocery resources without reading them into the prompt", async () => {
  storeToken("granted");
  results.set("resources/list", { resources: [{ name: "Catalog", uri: "grocery://catalog" }] });

  const gateway = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("data: [DONE]\n\n"));

  try {
    await (await ask()).text();

    const [input, init] = gateway.mock.calls[0] ?? [];
    const sent = await new Request(input ?? "https://unsent.example.test", init).text();

    expect(sent).toContain("read_grocery_resource");
    expect(sent).toContain("Catalog");

    // The fake service rejects resources/read. An eager read would never reach the model.
    expect(gateway).toHaveBeenCalledTimes(1);
  } finally {
    results.set("resources/list", { resources: [] });
  }
});

test("two grocery validation errors force a final answer without another tool call", async () => {
  storeToken("granted");
  results.set("tools/call", {
    isError: true,
    content: [{ type: "text", text: "Invalid list ID" }],
  });

  const gateway = simulateToolCalls("get_shopping_list", {}, 2);

  try {
    await (await ask()).text();

    expect(gateway).toHaveBeenCalledTimes(3);

    const [input, init] = gateway.mock.calls[2];

    expect(await new Request(input, init).json()).toMatchObject({ tool_choice: "none" });
  } finally {
    results.delete("tools/call");
  }
});

function simulateToolCalls(name: string, args: Record<string, number>, repeats: number) {
  let calls = 0;

  return vi.spyOn(globalThis, "fetch").mockImplementation(() => {
    const n = ++calls;

    const delta =
      n <= repeats
        ? {
            role: "assistant",
            tool_calls: [
              {
                index: 0,
                id: `call_${n}`,
                type: "function",
                function: { name, arguments: JSON.stringify(args) },
              },
            ],
          }
        : { role: "assistant", content: "Unable to read lists." };

    const chunk = {
      choices: [{ index: 0, delta, finish_reason: n <= repeats ? "tool_calls" : "stop" }],
    };

    return Promise.resolve(
      new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
  });
}

test("a resource lookup returns only the requested page to the model", async () => {
  storeToken("granted");

  const uri = "grocery://catalog";

  results.set("resources/list", { resources: [{ name: "Catalog", uri }] });
  results.set("resources/read", { contents: [{ uri, text: "x".repeat(8000) + "last page" }] });

  const gateway = simulateToolCalls("read_grocery_resource", { index: 0, page: 1 }, 1);

  try {
    await (await ask()).text();

    const [input, init] = gateway.mock.calls[1];
    const body = await new Request(input, init).text();

    expect(body).toContain("last page");
    expect(body).not.toContain("x".repeat(100));
  } finally {
    results.set("resources/list", { resources: [] });
    results.delete("resources/read");
  }
});
