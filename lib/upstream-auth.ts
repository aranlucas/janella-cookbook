import { genericOAuth } from "better-auth/plugins";

export const issuer = "https://auth.aranlucas.workers.dev/api/auth";

export function sharedAuthOptions(clientId: string, clientSecret: string) {
  return {
    emailAndPassword: { enabled: false },
    account: { encryptOAuthTokens: true, accountLinking: { enabled: false } },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: "aran-auth",
            clientId,
            clientSecret,
            tokenEndpointAuth: { method: "client_secret_post" },
            discoveryUrl: issuer + "/.well-known/openid-configuration",
            scopes: ["openid", "profile", "email"],
            pkce: true,
            requireIdTokenVerification: true,
            disableProviderLogout: true,
          },
        ],
      }),
    ],
  };
}
