// @vitest-environment node

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";

const vector = Array.from({ length: 1024 }, () => 0.25);

const embeddingRequestSchema = z.object({ input: z.array(z.string()) });

/** A router that embeds every input and records what it was asked to embed. */
function stubRouter(failFirst = false) {
  const embedded: string[] = [];

  const fetchMock = vi.fn<typeof fetch>().mockImplementation((_url, init) => {
    const [input] = embeddingRequestSchema.parse(JSON.parse(z.string().parse(init?.body))).input;
    embedded.push(input);

    if (failFirst && embedded.length === 1) {
      return Promise.resolve(Response.json({ error: "busy" }, { status: 503 }));
    }

    return Promise.resolve(
      Response.json({
        object: "list",
        model: "bge-m3",
        data: [{ object: "embedding", index: 0, embedding: vector }],
        usage: { prompt_tokens: 2, total_tokens: 2 },
      }),
    );
  });

  vi.stubGlobal("fetch", fetchMock);

  return embedded;
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("ZEROROUTER_API_KEY", "synthetic-router-key");
  vi.stubEnv("ZEROROUTER_BASE_URL", "https://router.example/v1");
  vi.stubEnv("ZEROROUTER_EMBEDDING_MODEL", "bge-m3");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("a repeated search reuses its vector instead of asking the router again", async () => {
  const embedded = stubRouter();
  const { embedSearchQuery } = await import("@/lib/query-embedding");

  expect((await embedSearchQuery("tomato soup"))._unsafeUnwrap()).toEqual(vector);
  expect((await embedSearchQuery("tomato soup"))._unsafeUnwrap()).toEqual(vector);
  expect((await embedSearchQuery("lentil stew")).isOk()).toBe(true);
  expect(embedded).toEqual(["tomato soup", "lentil stew"]);
});

test("a failed embedding is not reused, so the next search asks again", async () => {
  const embedded = stubRouter(true);
  const { embedSearchQuery } = await import("@/lib/query-embedding");

  expect((await embedSearchQuery("tomato soup")).isErr()).toBe(true);
  expect((await embedSearchQuery("tomato soup"))._unsafeUnwrap()).toEqual(vector);
  expect(embedded).toEqual(["tomato soup", "tomato soup"]);
});

test("the cache holds a bounded number of queries and drops the least recently used", async () => {
  const embedded = stubRouter();
  const { embedSearchQuery, QUERY_EMBEDDING_CACHE_SIZE } = await import("@/lib/query-embedding");

  const queries = Array.from(
    { length: QUERY_EMBEDDING_CACHE_SIZE },
    (_, index) => `query ${index}`,
  );

  for (const query of queries) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Insertion order decides which query is oldest.
    await embedSearchQuery(query);
  }

  // Using the oldest query makes "query 1" the least recently used.
  await embedSearchQuery("query 0");
  await embedSearchQuery("one query too many");
  await embedSearchQuery("query 0");
  await embedSearchQuery("query 1");

  expect(embedded).toEqual([...queries, "one query too many", "query 1"]);
});
