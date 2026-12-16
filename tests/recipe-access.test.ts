// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";
import { parseUserInput } from "better-auth/db";
import {
  createRecipe,
  deleteRecipe,
  getMyFavoriteIds,
  markAsCooked,
  toggleFavorite,
  updateRecipe,
} from "@/lib/actions";
import { previewRecipe, restoreRecipePreview } from "@/lib/imports/actions";
import { auth } from "@/lib/auth";
import { canManageRecipe, type Viewer } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { deleteRecipeAs, saveRecipe, updateRecipeAs } from "@/lib/recipe-service";
import { safeReturnPath } from "@/lib/validations";
import { cook, makeRecipe } from "./fixtures/recipe";

// A request without a session cookie. The real session lookup then runs and finds no member.
// oxlint-disable-next-line anti-slop/no-module-mocking -- framework request hooks have no injectable test boundary
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(new Headers()) }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- framework request hooks have no injectable test boundary
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- suppress deferred work outside a Next request
vi.mock("next/server", () => ({ after: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

const otherCook: Viewer = { id: "other-cook", name: "Marcus", role: "member" };
const admin: Viewer = { id: "admin", name: "Janella", role: "admin" };

const input = {
  title: "Soup",
  sourceType: "MANUAL",
  ingredients: [{ name: "Carrot" }],
  instructions: [{ text: "Simmer" }],
} as const;

// Every Server Action is a public endpoint: hiding a button does not protect it.
describe("a visitor without a session", () => {
  const signInRequired = { success: false, code: "SIGN_IN_REQUIRED" };

  test("cannot write through any recipe action", async () => {
    const writes = [
      vi.spyOn(prisma.recipe, "create"),
      vi.spyOn(prisma.recipe, "update"),
      vi.spyOn(prisma.recipe, "delete"),
      vi.spyOn(prisma.favorite, "upsert"),
      vi.spyOn(prisma.favorite, "deleteMany"),
      vi.spyOn(prisma, "$transaction"),
    ];

    expect(await createRecipe(input)).toMatchObject(signInRequired);
    expect(await updateRecipe("recipe", { title: "Mine now" })).toMatchObject(signInRequired);
    expect(await deleteRecipe("recipe")).toMatchObject(signInRequired);
    expect(await toggleFavorite("recipe", true)).toMatchObject(signInRequired);
    expect(await markAsCooked("recipe")).toMatchObject(signInRequired);

    for (const write of writes) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  test("cannot spend import quota or restore a draft over someone's recipe", async () => {
    const lookup = vi.spyOn(prisma.recipe, "findUnique");
    const form = new FormData();
    form.set("source", "text");
    form.set("content", "Soup\n\nIngredients\n1 carrot\n\nInstructions\nSimmer.");

    expect(await previewRecipe(form)).toMatchObject(signInRequired);
    expect(
      await restoreRecipePreview({
        id: "b3c0f8e4-9d79-4bd3-83db-cdc581290fe8",
        draft: {
          ...input,
          ingredients: [...input.ingredients],
          instructions: [...input.instructions],
        },
        existingId: "recipe",
        expectedUpdatedAt: null,
      }),
    ).toMatchObject(signInRequired);
    expect(lookup).not.toHaveBeenCalled();
  });

  test("has no favorites", async () => {
    const lookup = vi.spyOn(prisma.favorite, "findMany");

    expect(await getMyFavoriteIds()).toEqual([]);
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe("recipe ownership", () => {
  test.each([
    { who: "the cook who shared it", viewer: cook, createdById: cook.id, allowed: true },
    { who: "another member", viewer: otherCook, createdById: cook.id, allowed: false },
    { who: "an admin", viewer: admin, createdById: cook.id, allowed: true },
    {
      who: "a member, for a recipe with no author",
      viewer: cook,
      createdById: null,
      allowed: false,
    },
    {
      who: "an admin, for a recipe with no author",
      viewer: admin,
      createdById: null,
      allowed: true,
    },
    { who: "a visitor", viewer: null, createdById: cook.id, allowed: false },
    {
      who: "a visitor, for a recipe with no author",
      viewer: null,
      createdById: null,
      allowed: false,
    },
  ])("$who may manage the recipe: $allowed", ({ viewer, createdById, allowed }) => {
    expect(canManageRecipe(viewer, { createdById })).toBe(allowed);
  });

  test("another member cannot edit or delete a recipe, and nothing is written", async () => {
    vi.spyOn(prisma.recipe, "findUnique").mockResolvedValue(makeRecipe());
    vi.spyOn(console, "error").mockImplementation(() => {});
    const transaction = vi.spyOn(prisma, "$transaction");
    const remove = vi.spyOn(prisma.recipe, "delete");

    expect(await updateRecipeAs(otherCook, "recipe", { title: "Mine now" })).toMatchObject({
      success: false,
      code: "FORBIDDEN",
    });
    expect(await deleteRecipeAs(otherCook, "recipe")).toMatchObject({
      success: false,
      code: "FORBIDDEN",
    });
    expect(transaction).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  test("the cook who shared a recipe can delete it", async () => {
    vi.spyOn(prisma.recipe, "findUnique").mockResolvedValue(makeRecipe());
    const remove = vi.spyOn(prisma.recipe, "delete").mockResolvedValue(makeRecipe());

    expect(await deleteRecipeAs(cook, "recipe")).toEqual({ success: true, data: null });
    expect(remove).toHaveBeenCalledWith({ where: { id: "recipe" } });
  });

  // A save key is a retry token. Guessing or replaying someone else's must not hand over their recipe.
  test("a save key only answers for the member who used it", async () => {
    const saveKey = "b3c0f8e4-9d79-4bd3-83db-cdc581290fe8";
    vi.spyOn(prisma.recipe, "findUnique").mockResolvedValue(makeRecipe({ saveKey }));
    const create = vi.spyOn(prisma.recipe, "create");

    expect(await saveRecipe(input, saveKey, otherCook)).toEqual({
      success: false,
      error: "Invalid save key",
    });
    expect(await saveRecipe(input, saveKey, cook)).toMatchObject({
      success: true,
      slug: "soup",
    });
    expect(create).not.toHaveBeenCalled();
  });
});

// Account creation and profile updates pass their request body through this parser. Admins edit every
// recipe, so a body that names a role must never be able to grant one.
describe("the member role", () => {
  test("account creation ignores a requested role and every account starts as a member", () => {
    expect(parseUserInput(auth.options, { role: "admin" }, "create")).toMatchObject({
      role: "member",
    });
  });

  test("a profile update cannot change the role", () => {
    expect(() => parseUserInput(auth.options, { role: "admin" }, "update")).toThrow(
      "role is not allowed to be set",
    );
  });
});

// The sign-in pages forward to ?next=. Only this site's own paths may be followed.
test.each([
  ["/recipes/new", "/recipes/new"],
  ["/recipe/soup/edit?from=card", "/recipe/soup/edit?from=card"],
  ["https://evil.example/login", "/"],
  ["//evil.example", "/"],
  [String.raw`/\evil.example`, "/"],
  // Browsers drop tabs and newlines from a URL, which would turn these into //evil.example.
  ["/\t/evil.example", "/"],
  ["/\n/evil.example", "/"],
  ["javascript:alert(1)", "/"],
  [undefined, "/"],
  [["/a", "/b"], "/"],
])("sign-in return path %j resolves to %s", (value, expected) => {
  expect(safeReturnPath(value)).toBe(expected);
});
