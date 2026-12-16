import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { decodeJwt } from "jose";
import { z } from "zod";
import { genericOAuth } from "better-auth/plugins";

export const issuer = "https://auth.aranlucas.workers.dev/api/auth";

const profile = z.object({
  sub: z.string().min(1),
  email: z.email(),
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
            tokenEndpointAuth: { method: "client_secret_post" },
            discoveryUrl: issuer + "/.well-known/openid-configuration",
            scopes: ["openid", "profile", "email"],
            pkce: true,
            requireIdTokenVerification: true,
            // genericOAuth verifies the signature and nonce before invoking this
            // hook for ID tokens. Never fall back to an access-token profile.
            getUserInfo({ idToken }) {
              if (!idToken) {
                return Promise.resolve(null);
              }

              const claims = profile.safeParse(decodeJwt(idToken));

              if (!claims.success) {
                return Promise.resolve(null);
              }

              const { sub, email, name, email_verified, picture } = claims.data;

              return Promise.resolve({
                sub,
                email,
                name: name ?? "",
                emailVerified: email_verified === true,
                image: picture ?? undefined,
              });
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
