import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

const SESSION_SECRET_HELP =
  "Set BETTER_AUTH_SECRET to at least 32 random characters (openssl rand -base64 32)";

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url(),
    DATABASE_SSL_CA: z.string().trim().min(1).optional(),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),
    ZEROROUTER_API_KEY: z.string().min(1).optional(),
    ZEROROUTER_BASE_URL: z.url().default("https://router.lucasarango.space/v1"),
    // Every supported family has its own versioned index. Keep the legacy option for staged rollback.
    ZEROROUTER_EMBEDDING_MODEL: z.enum(["bge-m3", "embeddinggemma-300m"]).default("bge-m3"),
    BETTER_AUTH_CLIENT_ID: z.string().min(1).optional(),
    BETTER_AUTH_CLIENT_SECRET: z.string().min(1).optional(),
    // Signs account sessions. Local development and tests fall back to a fixed value in lib/auth.ts.
    BETTER_AUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string(SESSION_SECRET_HELP).min(32, SESSION_SECRET_HELP)
        : z.string().min(32, SESSION_SECRET_HELP).optional(),
    // Canonical origin for sign-in, for hosts lib/auth.ts cannot work out by itself.
    BETTER_AUTH_URL: z.url().optional(),
    SITE_URL: z.string().trim().min(1).optional(),
    APP_URL: z.string().trim().min(1).optional(),
    RAILWAY_PUBLIC_DOMAIN: z.string().trim().min(1).optional(),
    VERCEL_ENV: z.string().optional(),
    VERCEL_URL: z.string().trim().min(1).optional(),
    VERCEL_BRANCH_URL: z.string().trim().min(1).optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().trim().min(1).optional(),
  },
  client: {
    NEXT_PUBLIC_SITE_URL: z.string().trim().min(1).optional(),
    NEXT_PUBLIC_APP_URL: z.string().trim().min(1).optional(),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_SSL_CA: process.env.DATABASE_SSL_CA,
    DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
    ZEROROUTER_API_KEY: process.env.ZEROROUTER_API_KEY,
    ZEROROUTER_BASE_URL: process.env.ZEROROUTER_BASE_URL,
    ZEROROUTER_EMBEDDING_MODEL: process.env.ZEROROUTER_EMBEDDING_MODEL,
    BETTER_AUTH_CLIENT_ID: process.env.BETTER_AUTH_CLIENT_ID,
    BETTER_AUTH_CLIENT_SECRET: process.env.BETTER_AUTH_CLIENT_SECRET,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    SITE_URL: process.env.SITE_URL,
    APP_URL: process.env.APP_URL,
    RAILWAY_PUBLIC_DOMAIN: process.env.RAILWAY_PUBLIC_DOMAIN,
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_URL: process.env.VERCEL_URL,
    VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  },
  emptyStringAsUndefined: true,
});
