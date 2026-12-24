// oxlint-disable-next-line import/no-unassigned-import -- Validate configuration before Next.js builds or starts.
import "./lib/env.ts";

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  transpilePackages: [],
  // AI SDK URL fetching loads undici dynamically, so include it in serverless bundles.
  outputFileTracingIncludes: { "/*": ["./node_modules/undici/**/*"] },
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
    // Browsers keep cached pages for 5 minutes by default, which hides other cooks' edits.
    staleTimes: { static: 30 },
  },
  agentRules: false,
  // `next start` tells browsers to show their own old copy of a cached page first, so a cook would not
  // see an edit they just saved. An expiry equal to the pages' revalidate time (one day) drops that
  // header. Vercel never sends it to browsers, and there a longer expiry keeps quiet pages fast.
  expireTime: process.env.VERCEL ? undefined : 86400,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
