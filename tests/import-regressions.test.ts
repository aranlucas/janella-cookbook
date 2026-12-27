// @vitest-environment node
import { describe, expect, test } from "vitest";
import { decodeBody } from "@/lib/imports/decode-body";
import { parseIngredientLine } from "@/lib/imports/ingredient-line";
import { scaleQuantity } from "@/lib/scale-recipe";
import { generateTagSlug } from "@/lib/slug";

describe("ingredient amounts the importer saves can be scaled", () => {
  // Each written form is imported whole, then doubled by the scaler, as a visitor would see it.
  test.each([
    ["1 1/2 cups flour", "1 1/2", "3"],
    ["1⁄2 cup milk", "1⁄2", "1"],
    ["2 1/4 cups sugar", "2 1/4", "4 1/2"],
    ["⅙ tsp salt", "⅙", "⅓"],
    ["⅚ cup oil", "⅚", "1⅔"],
    ["1½ cups rice", "1½", "3"],
    ["1,5 dl cream", "1,5", "3"],
    ["1/2 – 3/4 cup water", "1/2 – 3/4", "1 – 1 1/2"],
    ["2 — 3 eggs", "2 — 3", "4 — 6"],
  ])("%s", (line, quantity, doubled) => {
    const parsed = parseIngredientLine(line);

    expect(parsed.quantity).toBe(quantity);
    expect(scaleQuantity(parsed.quantity ?? "", 2)).toBe(doubled);
  });
});

describe("ingredient names", () => {
  test.each([
    ["1 lb boneless, skinless chicken breasts", "boneless skinless chicken breasts", undefined],
    ["2 large, ripe avocados", "large ripe avocados", undefined],
    // A comma after the ingredient still starts the notes.
    ["1 cup flour, sifted", "flour", "sifted"],
    ["Salt and pepper, to taste", "Salt and pepper", "to taste"],
  ])("%s", (line, name, notes) => {
    const parsed = parseIngredientLine(line);

    expect({ name: parsed.name, notes: parsed.notes }).toEqual({ name, notes });
  });
});

describe("decodeBody", () => {
  const latin1 = Uint8Array.from([0x43, 0x72, 0xe8, 0x6d, 0x65]);

  test("uses the charset in the Content-Type header", () => {
    expect(decodeBody(latin1, "text/html; charset=ISO-8859-1")).toBe("Crème");
  });

  test("uses a meta charset when the header has none", () => {
    const html = new TextEncoder().encode('<meta charset="iso-8859-1">');
    const body = Uint8Array.from([...html, ...latin1]);

    expect(decodeBody(body, "text/html")).toBe('<meta charset="iso-8859-1">Crème');
  });

  test("keeps UTF-8 pages and survives an unknown label", () => {
    const utf8 = new TextEncoder().encode("Crème");

    expect(decodeBody(utf8, "text/html; charset=utf-8")).toBe("Crème");
    expect(decodeBody(utf8)).toBe("Crème");
    expect(decodeBody(utf8, "text/html; charset=not-a-charset")).toBe("Crème");
  });
});

describe("generateTagSlug", () => {
  test("keeps Latin slugs as they were", () => {
    expect(generateTagSlug("Comfort Food")).toBe("comfort-food");
  });

  test("gives different non-Latin tags different, repeatable slugs", () => {
    const [sushi, kimchi] = ["寿司", "김치"].map((name) => generateTagSlug(name));

    expect(sushi).toMatch(/^tag_[0-9a-f]{64}$/);
    expect(kimchi).toMatch(/^tag_[0-9a-f]{64}$/);
    expect(sushi).not.toBe(kimchi);
    expect(generateTagSlug("寿司")).toBe(sushi);
  });

  test("keeps fallback slugs case insensitive when the normal slug is taken", () => {
    const taken = new Set(["sushi"]);
    const fallback = generateTagSlug("Sushi", taken);

    expect(fallback).toMatch(/^tag_[0-9a-f]{64}$/);
    expect(generateTagSlug("SUSHI", taken)).toBe(fallback);
  });
});
