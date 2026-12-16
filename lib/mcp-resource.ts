import { env } from "./env";

export const resource = env.BETTER_AUTH_URL
  ? new URL("/api/mcp", env.BETTER_AUTH_URL).href
  : undefined;

export const scope = "cookbook:access";
