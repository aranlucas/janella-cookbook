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
  cookies: () => Promise.resolve(new Map()),
}));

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
  vi.spyOn(mcp, "mcpFetch").mockImplementation((input) => {
    const body = discovery.get(input instanceof Request ? input.url : input.toString());

    return Promise.resolve(new Response(body, { status: body ? 200 : 404 }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("the assistant asks for grocery sign-in when the authorization server is on another origin", async () => {
  const response = await chat(
    new Request("https://cookbook.example.test/api/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: [{ id: "q1", role: "user", parts: [{ type: "text", text: "Hi" }] }],
      }),
    }),
  );

  expect(response.status).toBe(401);

  const { error, authorizationUrl } = signInSchema.parse(await response.json());
  expect(error).toBe("auth_required");
  expect(new URL(authorizationUrl).origin).toBe(ISSUER);
});
