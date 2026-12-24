"use client";

import { ListChecks } from "lucide-react";
import { IngredientText } from "@/components/recipe/ingredient-text";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { groupByHeading } from "@/lib/recipe-groups";
import type { Ingredient } from "@/types/recipe";

interface AllIngredientsSheetProps {
  readonly ingredients: readonly Ingredient[];
}

export function AllIngredientsSheet({ ingredients }: AllIngredientsSheetProps) {
  const groups = groupByHeading(ingredients);

  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" className="h-11 gap-2 px-3 sm:px-4" />}>
        <ListChecks aria-hidden="true" />
        Ingredients
      </SheetTrigger>
      <SheetContent side="right" className="overflow-y-auto pbe-6 data-[side=right]:w-11/12">
        <SheetHeader className="pbe-0">
          <SheetTitle className="font-display text-2xl font-semibold">Ingredients</SheetTitle>
          <SheetDescription>Everything in the recipe, at your servings.</SheetDescription>
        </SheetHeader>
        {groups.map(({ name, items }) => (
          <div key={name || "ungrouped"} className="px-4">
            {name && (
              <h3 className="mbe-1 font-sans text-base font-semibold tracking-normal">{name}</h3>
            )}
            <ul>
              {items.map((ingredient) => (
                <li
                  key={ingredient.id}
                  className="border-be border-dashed border-foreground/15 py-2.5 text-lg leading-snug wrap-anywhere last:border-be-0"
                >
                  <IngredientText ingredient={ingredient} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </SheetContent>
    </Sheet>
  );
}
