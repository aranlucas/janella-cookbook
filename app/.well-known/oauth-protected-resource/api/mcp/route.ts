import { metadataResponse } from "@better-auth/oauth-provider";
import { resource, scope } from "@/lib/mcp-resource";
import { issuer } from "@/lib/upstream-auth";

export function GET() {
  if (!resource) {
    return new Response("Set BETTER_AUTH_URL", { status: 503 });
  }

  const response = metadataResponse({
    resource,
    authorization_servers: [issuer],
    scopes_supported: [scope],
    bearer_methods_supported: ["header"],
    resource_name: "Janella Cookbook",
  });

  response.headers.set("Access-Control-Allow-Origin", "*");

  return response;
}
