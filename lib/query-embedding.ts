import { okAsync, type ResultAsync } from "neverthrow";
import { generateEmbedding } from "./embeddings";
import type { ExternalApiError } from "./errors";

/** Distinct queries kept per server instance. 100 vectors of 1,024 numbers take about 800 KB. */
export const QUERY_EMBEDDING_CACHE_SIZE = 100;

// A Map iterates in insertion order, so the least recently used query is always first.
const recentQueries = new Map<string, readonly number[]>();

/**
 * Embed a search query, reusing the vector when this server instance embedded the same query
 * recently. Readers page through results and repeat popular searches, and every embedding is
 * a call to the router. lru-cache would do the same, but a Map covers it without a dependency.
 * Failures aren't cached, so the next search asks again.
 */
export function embedSearchQuery(query: string): ResultAsync<readonly number[], ExternalApiError> {
  const cached = recentQueries.get(query);

  if (cached) {
    recentQueries.delete(query);
    recentQueries.set(query, cached);

    return okAsync(cached);
  }

  return generateEmbedding(query).map((vector) => {
    recentQueries.set(query, vector);

    const [oldest] = recentQueries.keys();

    if (recentQueries.size > QUERY_EMBEDDING_CACHE_SIZE && oldest !== undefined) {
      recentQueries.delete(oldest);
    }

    return vector;
  });
}

/** Forget every cached query, so a test that counts router calls isn't served an earlier vector. */
export function clearQueryEmbeddingCache(): void {
  recentQueries.clear();
}
