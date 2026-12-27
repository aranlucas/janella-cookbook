function tryParseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * Normalize user/imported image URLs into a safe absolute URL.
 * Supports protocol-relative URLs and only allows HTTP(S).
 */
export function normalizeRecipeImageUrl(input: string | null | undefined): string | null {
  if (!input) {
    return null;
  }

  const trimmed = input.trim();

  if (!trimmed) {
    return null;
  }

  const normalized = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  const parsed = tryParseUrl(normalized);

  if (!parsed) {
    return null;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return null;
  }

  return parsed.toString();
}

export function recipeImageSrc(input: string | null | undefined): string | null {
  const normalized = normalizeRecipeImageUrl(input);

  if (!normalized) {
    return null;
  }

  const url = new URL(normalized);
  url.protocol = "https:";

  return url.toString();
}
