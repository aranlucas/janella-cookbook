import { createGuardedFetch } from "guarded-fetch";

/**
 * The grocery MCP server signs in through an authorization server on another origin. On Node.js,
 * `@ai-sdk/mcp` refuses to contact it without a fetch that validates DNS as it connects.
 */
export const mcpFetch = createGuardedFetch();
