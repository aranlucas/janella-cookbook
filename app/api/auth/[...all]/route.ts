import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";

const handlers = toNextJsHandler(auth);
export const GET = handlers.GET;

export function POST(request: Request) {
  if (
    new URL(request.url).pathname.endsWith("/sign-in/social") &&
    (!env.BETTER_AUTH_CLIENT_ID || !env.BETTER_AUTH_CLIENT_SECRET)
  ) {
    return Response.json(
      { message: "Set BETTER_AUTH_CLIENT_ID and BETTER_AUTH_CLIENT_SECRET to enable sign-in." },
      { status: 503 },
    );
  }

  return handlers.POST(request);
}
