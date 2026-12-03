import { betterAuth, type BetterAuthOptions } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

// Local development and tests run without configuration. lib/env.ts requires a real secret in production.
const DEVELOPMENT_SECRET = "janella-cookbook-development-secret-not-for-production";

const LOCAL_HOSTS = ["localhost", "localhost:*", "127.0.0.1:*", "*.localhost", "*.localhost:*"];

/**
 * The origins sign-in is served from. An explicit BETTER_AUTH_URL wins. Otherwise each request
 * must arrive on a host this deployment is known by (Vercel gives every deployment several),
 * and only a deployment with no known host accepts localhost.
 */
function resolveBaseUrl(): BetterAuthOptions["baseURL"] {
  if (env.BETTER_AUTH_URL) {
    return env.BETTER_AUTH_URL;
  }

  const deploymentHosts = [
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_URL,
    env.RAILWAY_PUBLIC_DOMAIN,
  ].flatMap((host) => (host ? [host.replace(/^https?:\/\//i, "").replace(/\/.*$/, "")] : []));

  return { allowedHosts: deploymentHosts.length > 0 ? deploymentHosts : LOCAL_HOSTS };
}

export const auth = betterAuth({
  appName: "Janella's Kitchen",
  secret: env.BETTER_AUTH_SECRET ?? DEVELOPMENT_SECRET,
  baseURL: resolveBaseUrl(),
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      // Promoted in the database only (docs/accounts.md); sign-up cannot set it.
      role: { type: "string", required: false, defaultValue: "member", input: false },
    },
  },
  session: {
    // Most session reads are answered from a signed cookie instead of the database.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  // Open sign-up: counters must be shared by every function instance.
  rateLimit: { storage: "database" },
  // Keep last: lets Server Actions set auth cookies.
  plugins: [nextCookies()],
});
