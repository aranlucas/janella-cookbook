import { z } from "zod";
import { createMcpProtectedRequestHandler } from "@better-auth/mcp";
import { parseAccessTokenAuthorization } from "better-auth/oauth2";
import { resource, scope } from "@/lib/mcp-resource";
import { issuer } from "@/lib/upstream-auth";
import type { AuthInfo } from "@modelcontextprotocol/server";
import { createMcpHandler } from "mcp-handler";
import { registerRecipeTools } from "@/lib/recipe-mcp";

export const runtime = "nodejs";

export const maxDuration = 60;

const mcpHandler = createMcpHandler(registerRecipeTools, {
  serverInfo: { name: "janella-cookbook", version: "1.0.0" },
  instructions:
    "Browse saved recipes and add recipes to Janella Cookbook. Use list_recipes to find slugs, then get_recipe to view full recipes.",
  maxSubscriptions: 0,
});

function handleProtectedRequest(request: Request) {
  if (!resource) {
    return Response.json({ error: "Set BETTER_AUTH_URL to enable MCP." }, { status: 503 });
  }

  const authorization = parseAccessTokenAuthorization(request.headers.get("Authorization"));

  return createMcpProtectedRequestHandler(
    {
      issuer,
      audience: resource,
      jwksUrl: issuer + "/jwks",
      requiredScopes: [scope],
      jwtVerifyOptions: {
        algorithms: ["RS256"],
        typ: "at+jwt",
        requiredClaims: ["sub", "client_id", "scope", "iat", "exp"],
      },
    },
    (verified, claims) => {
      const identity = z
        .object({ sub: z.string().min(1), client_id: z.string().min(1) })
        .safeParse(claims);

      if (!authorization?.token || !identity.success || claims.cnf !== undefined) {
        return new Response(null, { status: 403 });
      }

      const auth: AuthInfo = {
        token: authorization.token,
        clientId: identity.data.client_id,
        scopes: [scope],
        expiresAt: claims.exp,
      };

      return mcpHandler(Object.assign(verified, { auth }));
    },
  )(request);
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
};

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...cors,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers":
        "Authorization, Content-Type, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
    },
  });
}

async function handler(request: Request) {
  const response = await handleProtectedRequest(request);

  for (const [name, value] of Object.entries(cors)) {
    response.headers.set(name, value);
  }

  return response;
}

export { handler as GET, handler as POST };
