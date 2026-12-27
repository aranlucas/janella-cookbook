import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware } from "better-auth/api";
import { createRemoteJWKSet, decodeJwt, errors, jwtVerify } from "jose";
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

// OpenID Connect Back-Channel Logout 1.0, section 2.4. A nonce marks an ID token, not a logout token.
const logoutClaims = z.object({
  sub: z.string().min(1),
  nonce: z.never().optional(),
  events: z.object({ "http://schemas.openid.net/event/backchannel-logout": z.object({}) }),
});

/**
 * Ends a cook's sessions here when they sign out of shared Auth or are banned there.
 * Better Auth sends these notices as a provider but has no receiver for its OAuth clients.
 */
function backchannelLogout(clientId: string) {
  const keys = createRemoteJWKSet(new URL(issuer + "/jwks"));

  async function verify(token: string) {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        audience: clientId,
        algorithms: ["RS256"],
        typ: "logout+jwt",
        requiredClaims: ["iat", "exp", "jti"],
      });

      return payload;
    } catch (error) {
      // An unreachable key server is an outage, not a bad token.
      if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout)) {
        return null;
      }

      throw error;
    }
  }

  return {
    id: "sidequest-backchannel-logout",
    endpoints: {
      backchannelLogout: createAuthEndpoint(
        "/backchannel-logout",
        {
          method: "POST",
          body: z.object({ logout_token: z.string().min(1) }),
          metadata: { allowedMediaTypes: ["application/x-www-form-urlencoded"] },
        },
        async (ctx) => {
          ctx.setHeader("Cache-Control", "no-store");

          const claims = logoutClaims.safeParse(await verify(ctx.body.logout_token));

          if (!claims.success) {
            throw new APIError("BAD_REQUEST", { message: "Invalid logout token." });
          }

          const { internalAdapter } = ctx.context;

          const account = await internalAdapter.findAccountByKey({
            providerId: "sidequest",
            accountId: claims.data.sub,
          });

          if (account) {
            await internalAdapter.deleteUserSessions(account.userId);
          }

          return ctx.json({});
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}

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
      backchannelLogout(clientId),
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
