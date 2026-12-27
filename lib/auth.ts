import { cookbookBaseUrl, sharedAuthOptions } from "./upstream-auth";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { revalidatePath } from "next/cache";
import { env } from "@/lib/env";
import { prisma, withDatabaseRetry } from "@/lib/prisma";

// Local browsing and tests run without a session secret. lib/env.ts requires a real secret in production.
const DEVELOPMENT_SECRET = "janella-cookbook-development-secret-not-for-production";

const LOCAL_HOSTS = ["localhost", "localhost:*", "127.0.0.1:*", "*.localhost", "*.localhost:*"];

/**
 * The origins sign-in is served from. Keep both registered production callbacks on the initiating host. Otherwise each request
 * must arrive on a host this deployment is known by (Vercel gives every deployment several),
 * and only a deployment with no known host accepts localhost.
 */
function resolveBaseUrl(): BetterAuthOptions["baseURL"] {
  if (env.BETTER_AUTH_URL) {
    return cookbookBaseUrl(env.BETTER_AUTH_URL);
  }

  const deploymentHosts = [
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_URL,
    env.RAILWAY_PUBLIC_DOMAIN,
  ].flatMap((host) => (host ? [host.replace(/^https?:\/\//i, "").replace(/\/.*$/, "")] : []));

  return { allowedHosts: deploymentHosts.length > 0 ? deploymentHosts : LOCAL_HOSTS };
}

const upstream =
  env.BETTER_AUTH_CLIENT_ID && env.BETTER_AUTH_CLIENT_SECRET
    ? sharedAuthOptions(env.BETTER_AUTH_CLIENT_ID, env.BETTER_AUTH_CLIENT_SECRET)
    : undefined;

// Retry only the limiter's read. Replaying a counter write could count a request twice.
const authPrisma = prisma.$extends({
  query: {
    rateLimit: {
      findMany({ args, query }) {
        return withDatabaseRetry(() => query(args), {
          // Limit this to closed connections. P2039 can also wrap permission errors.
          retryIf: (error) => error instanceof Error && "code" in error && error.code === "P1017",
        });
      },
    },
  },
});

export const auth = betterAuth({
  appName: "Janella's Kitchen",
  secret: env.BETTER_AUTH_SECRET ?? DEVELOPMENT_SECRET,
  baseURL: resolveBaseUrl(),
  database: prismaAdapter(authPrisma, { provider: "postgresql" }),
  ...upstream,
  disabledPaths: [
    "/sign-up/email",
    "/sign-in/email",
    "/link-social",
    "/unlink-account",
    "/change-password",
    "/set-password",
  ],
  advanced: { cookiePrefix: "janella-shared" },
  user: {
    additionalFields: {
      // Promoted in the database only. Clients cannot set it.
      role: { type: "string", required: false, defaultValue: "member", input: false },
    },
  },
  databaseHooks: {
    user: {
      update: {
        // Cached pages carry each cook's name as a byline.
        after() {
          revalidatePath("/");
          revalidatePath("/recipe/[slug]", "page");

          return Promise.resolve();
        },
      },
    },
  },
  session: {
    // Most session reads are answered from a signed cookie instead of the database.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: { storage: "database" },
  // Keep last: lets Server Actions set auth cookies.
  plugins: [...(upstream?.plugins ?? []), nextCookies()],
});
