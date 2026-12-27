import { z } from "zod";

const STORAGE_KEY = "janella_recent_searches";
const recentSearchesSchema = z.array(z.string());

/** The stored text, or null. A string snapshot stays equal between reads, unlike a parsed array. */
export function readRecentSearchesSnapshot(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage may be disabled.
    return null;
  }
}

export function subscribeRecentSearches(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);

  return () => window.removeEventListener("storage", onChange);
}

export function parseRecentSearches(raw: string | null): string[] {
  try {
    return raw ? recentSearchesSchema.parse(JSON.parse(raw)) : [];
  } catch {
    // Data may be from a previous app version.
    return [];
  }
}

export function readRecentSearches(): string[] {
  if (typeof window === "undefined") {
    return [];
  }

  return parseRecentSearches(readRecentSearchesSnapshot());
}

export function rememberSearch(query: string): void {
  try {
    const next = [query, ...readRecentSearches().filter((item) => item !== query)].slice(0, 8);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Search navigation remains available when browser storage is disabled.
  }
}
