// @vitest-environment node
import { z } from "zod";
import { expect, test, vi, afterEach } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { cookbookBaseUrl, sharedAuthOptions } from "@/lib/upstream-auth";

const issuer = "https://auth.aranlucas.workers.dev/api/auth";
const origin = "https://janella-cookbook.vercel.app";
const rsa = await generateKeyPair("RS256");

afterEach(() => vi.unstubAllGlobals());

async function runCallback(scenario: string, browserOrigin = origin) {
  const alg = ["RS384", "ES256"].includes(scenario) ? scenario : "RS256";
  const keys = alg === "RS256" ? rsa : await generateKeyPair(alg);
  const jwk = await exportJWK(keys.publicKey);
  const advertised = ["issuer", "retry"].includes(scenario) ? "https://other.example" : issuer;

  const userInfo = vi.fn(() =>
    Response.json({
      sub: scenario === "mismatch" ? "other" : "subject",
      email: scenario === "no-email" ? undefined : "test@example.org",
      name: "Test",
    }),
  );

  let discoveries = 0;
  let nonce = "";
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);

    if (url === issuer + "/jwks") {
      return Response.json({ keys: [jwk] });
    }

    if (url === issuer + "/oauth2/userinfo") {
      if (new Request(input, init).headers.get("authorization") !== "Bearer test") {
        return new Response(null, { status: 401 });
      }

      return userInfo();
    }

    if (url === issuer + "/token") {
      const request = new Request(input, init);

      if (
        new URLSearchParams(await request.text()).has("client_secret") ||
        request.headers.get("authorization") !== "Basic " + btoa("client:secret")
      ) {
        return Response.json({ error: "invalid_client" }, { status: 401 });
      }

      const idToken = await new SignJWT({
        nonce: scenario === "nonce" ? "wrong" : nonce,
      })
        .setProtectedHeader({ alg })
        .setSubject("subject")
        .setAudience("client")
        .setIssuer(advertised)
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(
          scenario === "signature" ? (await generateKeyPair("RS256")).privateKey : keys.privateKey,
        );

      return Response.json({
        access_token: "test",
        token_type: "Bearer",
        id_token: scenario === "missing" ? undefined : idToken,
        expires_in: 300,
      });
    }

    expect(url).toBe(issuer + "/.well-known/openid-configuration");

    if (scenario === "retry" && ++discoveries === 1) {
      return new Response(null, { status: 503 });
    }

    return Response.json({
      issuer: advertised,
      userinfo_endpoint: issuer + "/oauth2/userinfo",
      jwks_uri: issuer + "/jwks",
      authorization_endpoint: issuer + "/authorize",
      token_endpoint: issuer + "/token",
      id_token_signing_alg_values_supported: ["RS256", "RS384", "ES256"],
    });
  });

  const user = {
    id: "old",
    name: "Old",
    email: scenario === "mapped" ? "legacy@example.org" : "test@example.org",
    emailVerified: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const db = {
    user: ["mapped", "collision"].includes(scenario) ? [user] : [],
    account:
      scenario === "mapped"
        ? [{ id: "link", userId: "old", accountId: "subject", providerId: "sidequest" }]
        : [],
    session: [],
    verification: [],
  };

  const createAuth = () =>
    betterAuth({
      ...sharedAuthOptions("client", "secret"),
      baseURL: cookbookBaseUrl(origin),
      secret: "a-local-test-only-secret-of-adequate-length",
      database: memoryAdapter(db),
    });

  const res = await createAuth().handler(
    new Request(browserOrigin + "/api/auth/sign-in/social", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: browserOrigin,
        Host: new URL(browserOrigin).host,
      },
      body: JSON.stringify({ provider: "sidequest", callbackURL: "/favorites" }),
    }),
  );

  if (["issuer", "retry"].includes(scenario)) {
    return { result: res, db, userInfo };
  }

  const url = new URL(z.object({ url: z.url() }).parse(await res.json()).url);
  const callback = browserOrigin + "/api/auth/callback/sidequest";
  expect(url.searchParams.get("redirect_uri")).toBe(callback);
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  nonce = url.searchParams.get("nonce") ?? "";
  expect(nonce).toBeTruthy();

  const result = await createAuth().handler(
    new Request(callback + "?code=test&state=" + url.searchParams.get("state"), {
      headers: {
        Host: new URL(browserOrigin).host,
        cookie: res.headers
          .getSetCookie()
          .map((c) => c.split(";")[0])
          .join("; "),
      },
    }),
  );

  return { result, db, userInfo };
}

test.each(["issuer", "retry"])(
  "rejects changed discovery issuer (%s) before redirect",
  async (scenario) => {
    const { result, db } = await runCallback(scenario);
    expect(result.status).toBe(502);
    expect(db.session).toHaveLength(0);
  },
);

test.each(["nonce", "collision", "signature", "mismatch", "RS384", "ES256", "missing"])(
  "rejects %s",
  async (scenario) => {
    const { db, userInfo } = await runCallback(scenario);
    expect(userInfo).toHaveBeenCalledTimes(["collision", "mismatch"].includes(scenario) ? 1 : 0);
    expect(db.session).toHaveLength(0);
    expect(db.account).toHaveLength(0);
  },
);

test("an invited cook gets a new account tied to the subject", async () => {
  const { result, db } = await runCallback("valid");
  expect(result.headers.get("location")).toContain("/favorites");
  expect(db.account).toMatchObject([{ providerId: "sidequest", accountId: "subject" }]);
  expect(db.session).toHaveLength(1);
});

test("a mapped subject keeps the old user ID", async () => {
  const { db } = await runCallback("mapped");
  expect(db.session).toMatchObject([{ userId: "old" }]);
});

test("missing web client configuration refuses sign-in before discovery", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const { POST } = await import("@/app/api/auth/[...all]/route");
  const response = await POST(new Request(origin + "/api/auth/sign-in/social", { method: "POST" }));
  expect(response.status).toBe(503);
  expect(await response.text()).toContain("BETTER_AUTH_CLIENT_ID");
  expect(fetcher).not.toHaveBeenCalled();
});

test("rejects body credentials even alongside Basic", async () => {
  await runCallback("valid");

  const rejection = await fetch(issuer + "/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa("client:secret") },
    body: new URLSearchParams({ client_secret: "secret" }),
  });

  expect(rejection.status).toBe(401);
  expect(await rejection.json()).toEqual({ error: "invalid_client" });
});

test("missing email uses an unverified placeholder", async () => {
  const { db } = await runCallback("no-email");
  expect(db.user).toMatchObject([
    { email: "subject@users.sidequest.invalid", emailVerified: false, name: "Test" },
  ]);
});

test("a cook who starts on the custom host gets the callback and session there", async () => {
  const { result, db } = await runCallback("valid", "https://cookbook.lucasarango.space");
  expect(result.headers.get("location")).toContain("/favorites");
  expect(db.session).toHaveLength(1);
});
