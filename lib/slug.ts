import { createHash } from "node:crypto";
import slugify from "slugify";
import { ResultAsync } from "neverthrow";
import { prisma } from "./prisma";
import { AppError } from "./errors";

// slugify spells "<" and ">" out as "less" and "greater", so a tag in a title would read "lessbgreater".
const MARKUP = /<\/?[a-z][^<>]*>|[<>]/gi;

/** A saved recipe keeps its slug, so a change here only affects new recipes and changed titles. */
export function generateUniqueSlug(
  title: string,
  existingId?: string,
): ResultAsync<string, AppError> {
  // A title without a Latin letter or digit has an empty slug, and /recipe/ is no page.
  const baseSlug =
    slugify(title.replaceAll(MARKUP, " "), { lower: true, strict: true, trim: true }) || "recipe";

  const findAvailable = async (slug: string, counter: number): Promise<string> => {
    const existing = await prisma.recipe.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (!existing || existing.id === existingId) {
      return slug;
    }

    const nextCounter = counter + 1;

    if (nextCounter > 100) {
      throw new AppError("Could not generate unique slug", "SLUG_ERROR");
    }

    return findAvailable(`${baseSlug}-${counter}`, nextCounter);
  };

  return ResultAsync.fromPromise(findAvailable(baseSlug, 1), (error) =>
    error instanceof AppError
      ? error
      : new AppError(
          error instanceof Error ? error.message : "Slug generation failed",
          "SLUG_ERROR",
        ),
  );
}

export function generateTagSlug(name: string, taken?: ReadonlySet<string>): string {
  const slug = slugify(name, { lower: true, strict: true, trim: true });

  if (slug && slug.length <= 100 && !taken?.has(slug)) {
    return slug;
  }

  // Strict slugify never emits "_". Keep the fallback separate from ordinary tag slugs.
  return `tag_${createHash("sha256").update(name.toLowerCase()).digest("hex")}`;
}
