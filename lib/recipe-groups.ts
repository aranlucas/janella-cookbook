import type { Instruction } from "@/types/recipe";

interface Grouped {
  readonly group: string | null;
}

/** Ingredients or steps under one heading. "" holds the ones without a heading. */
export interface RecipeGroup<Item extends Grouped> {
  readonly name: string;
  readonly items: readonly Item[];
}

/** Groups in the order they first appear. */
export function groupByHeading<Item extends Grouped>(
  items: readonly Item[],
): readonly RecipeGroup<Item>[] {
  const groups = new Map<string, Item[]>();

  for (const item of items) {
    const name = item.group?.trim() ?? "";
    const group = groups.get(name) ?? [];
    group.push(item);
    groups.set(name, group);
  }

  return [...groups].map(([name, grouped]) => ({ name, items: grouped }));
}

/** Steps under their headings, in the order the recipe page and cook mode both show them. */
export function groupInstructions(
  instructions: readonly Instruction[],
): readonly RecipeGroup<Instruction>[] {
  return groupByHeading(instructions).map(({ name, items }) => ({
    name,
    items: items.toSorted((a, b) => a.sortOrder - b.sortOrder),
  }));
}
