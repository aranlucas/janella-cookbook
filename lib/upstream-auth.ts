import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { decodeJwt } from "jose";
import { z } from "zod";
import { genericOAuth } from "better-auth/plugins";

export const issuer = "https://auth.aranlucas.workers.dev/api/auth";

const profile = z.object({
  sub: z.string().min(1),
  email: z.email().nullish(),
  name: z.string().optional(),
  email_verified: z.boolean().optional(),
  picture: z.string().nullish(),
});

export function sharedAuthOptions(clientId: string, clientSecret: string) {
  return {
    emailAndPassword: { enabled: false },
    account: { encryptOAuthTokens: true, accountLinking: { enabled: false } },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: "sidequest",
            clientId,
            clientSecret,
            authentication: "basic",
            discoveryUrl: issuer + "/.well-known/openid-configuration",
            scopes: ["openid", "profile", "email"],
            pkce: true,
            requireIdTokenVerification: true,
            // genericOAuth verifies the signature and nonce before invoking this
            // hook for ID tokens. Never fall back to an access-token profile.
            async getUserInfo({ idToken, accessToken }) {
              if (!idToken || !accessToken) {
                return null;
              }

              const { sub } = decodeJwt(idToken);

              if (!sub) {
                return null;
              }

              const response = await fetch(issuer + "/oauth2/userinfo", {
                headers: { Authorization: "Bearer " + accessToken },
                redirect: "error",
              });

              if (!response.ok) {
                return null;
              }

              const info = profile.safeParse(await response.json());

              if (!info.success || info.data.sub !== sub) {
                return null;
              }

              const { email, name, email_verified, picture } = info.data;

              return {
                sub,
                email: email ?? sub + "@users.sidequest.invalid",
                name: name ?? "",
                emailVerified: !!email && email_verified === true,
                image: picture ?? undefined,
              };
            },
            disableProviderLogout: true,
          },
        ],
      }),
      {
        id: "sidequest-verification",
        hooks: {
          before: [
            {
              // Run after genericOAuth, including its on-demand discovery retry.
              matcher: ({ path }) => path === "/sign-in/social" || path === "/callback/:id",
              handler: createAuthMiddleware(({ context }) => {
                const provider = context.socialProviders.find((p) => p.id === "sidequest");

                if (!provider) {
                  return Promise.resolve();
                }

                if (
                  provider.issuer !== issuer ||
                  !provider.idToken ||
                  !("issuer" in provider.idToken) ||
                  provider.idToken.issuer !== issuer ||
                  !provider.idToken.algorithms?.includes("RS256") ||
                  !provider.requiresIdTokenNonce
                ) {
                  throw new APIError("BAD_GATEWAY", {
                    message: "Unexpected shared Auth discovery metadata.",
                  });
                }

                provider.idToken.algorithms = ["RS256"];

                return Promise.resolve();
              }),
            },
          ],
        },
      } satisfies BetterAuthPlugin,
    ],
  };
}

export function cookbookBaseUrl(configured: string) {
  const hosts = ["janella-cookbook.vercel.app", "cookbook.lucasarango.space"];

  if (hosts.includes(new URL(configured).host)) {
    return { allowedHosts: hosts, protocol: "https" as const };
  }

  return configured;
}
