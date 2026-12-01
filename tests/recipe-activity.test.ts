// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { markAsCooked, toggleFavorite } from "@/lib/actions";
import { prisma } from "@/lib/prisma";

afterEach(() => vi.restoreAllMocks());

test("public recipe actions reject malformed input before writing shared activity", async () => {
  const update = vi.spyOn(prisma.recipe, "update");

  expect(await markAsCooked(" ")).toEqual({ success: false, error: "Recipe ID is required" });
  // @ts-expect-error Server Action requests can carry values outside the client signature.
  expect(await toggleFavorite("recipe", "false")).toEqual({
    success: false,
    error: "Favorite must be true or false",
  });
  expect(update).not.toHaveBeenCalled();
});
