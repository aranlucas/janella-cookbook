import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url(),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),
    FREELLM_API_KEY: z.string().min(1).optional(),
    FREELLM_BASE_URL: z.url().default("https://freellmapi-production-1175.up.railway.app/v1"),
    FREELLM_MODEL: z.string().min(1).default("auto"),
    FREELLM_RECIPE_MODEL: z
      .string()
      .min(1)
      .default("auto:fast")
      // Existing deployments use "auto"; prioritize speed for recipe extraction there too.
      .transform((model) => (model === "auto" ? "auto:fast" : model)),
    // Every supported family has its own versioned index. Keep the legacy option for staged rollback.
    FREELLM_EMBEDDING_MODEL: z.enum(["bge-m3", "embeddinggemma-300m"]).default("bge-m3"),
    MCP_API_TOKEN: z.string().min(1).optional(),
    SITE_URL: z.string().trim().min(1).optional(),
    APP_URL: z.string().trim().min(1).optional(),
    RAILWAY_PUBLIC_DOMAIN: z.string().trim().min(1).optional(),
    VERCEL_URL: z.string().trim().min(1).optional(),
  },
  client: {
    NEXT_PUBLIC_SITE_URL: z.string().trim().min(1).optional(),
    NEXT_PUBLIC_APP_URL: z.string().trim().min(1).optional(),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
    FREELLM_API_KEY: process.env.FREELLM_API_KEY,
    FREELLM_BASE_URL: process.env.FREELLM_BASE_URL,
    FREELLM_MODEL: process.env.FREELLM_MODEL,
    FREELLM_RECIPE_MODEL: process.env.FREELLM_RECIPE_MODEL,
    FREELLM_EMBEDDING_MODEL: process.env.FREELLM_EMBEDDING_MODEL,
    MCP_API_TOKEN: process.env.MCP_API_TOKEN,
    SITE_URL: process.env.SITE_URL,
    APP_URL: process.env.APP_URL,
    RAILWAY_PUBLIC_DOMAIN: process.env.RAILWAY_PUBLIC_DOMAIN,
    VERCEL_URL: process.env.VERCEL_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  },
  emptyStringAsUndefined: true,
});
