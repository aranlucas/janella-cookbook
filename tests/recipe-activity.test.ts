// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { recordCook, setFavorite } from "@/lib/recipe-service";
import { prisma } from "@/lib/prisma";
import { cook } from "./fixtures/recipe";

afterEach(() => vi.restoreAllMocks());

test("member activity rejects malformed input before writing", async () => {
  const update = vi.spyOn(prisma.recipe, "update");
  const upsert = vi.spyOn(prisma.favorite, "upsert");
  const remove = vi.spyOn(prisma.favorite, "deleteMany");

  expect(await recordCook(" ")).toEqual({ success: false, error: "Recipe ID is required" });
  // @ts-expect-error Server Action requests can carry values outside the client signature.
  expect(await setFavorite(cook, "recipe", "false")).toEqual({
    success: false,
    error: "Favorite must be true or false",
  });
  expect(update).not.toHaveBeenCalled();
  expect(upsert).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});
