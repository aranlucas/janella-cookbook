// Preloaded into Next by serve.ts: answers shared Auth's key set with the local signing key.
const jwks = process.env.VERIFY_JWKS;
const realFetch = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input);

  return url === "https://auth.aranlucas.workers.dev/api/auth/jwks"
    ? Promise.resolve(new Response(jwks, { headers: { "content-type": "application/json" } }))
    : realFetch(input, init);
};
