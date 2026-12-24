"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { groupByHeading } from "@/lib/recipe-groups";
import { cn } from "@/lib/utils";
import { IngredientText } from "./ingredient-text";
import type { Ingredient } from "@/types/recipe";

interface IngredientListProps {
  readonly ingredients: readonly Ingredient[];
  readonly className?: string;
}

export function IngredientList({ ingredients, className }: IngredientListProps) {
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const toggleIngredient = (id: string) => {
    const newChecked = new Set(checked);

    if (newChecked.has(id)) {
      newChecked.delete(id);
    } else {
      newChecked.add(id);
    }

    setChecked(newChecked);
  };

  const groups = groupByHeading(ingredients);

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      {groups.map(({ name, items }) => (
        <div key={name || "ungrouped"}>
          {name && (
            <h3 className="mbe-1 font-sans text-sm font-semibold tracking-normal text-foreground">
              {name}
            </h3>
          )}
          <ul>
            {items.map((ingredient) => {
              const isChecked = checked.has(ingredient.id);

              return (
                <li
                  key={ingredient.id}
                  className="flex items-start gap-3 border-be border-dashed border-foreground/15 last:border-be-0"
                >
                  <Checkbox
                    id={ingredient.id}
                    checked={isChecked}
                    onCheckedChange={() => toggleIngredient(ingredient.id)}
                    className="mbs-3"
                  />
                  <label
                    htmlFor={ingredient.id}
                    className={cn(
                      "min-h-11 min-w-0 flex-1 cursor-pointer py-2 text-base leading-relaxed wrap-anywhere text-foreground transition-colors select-none",
                      isChecked && "text-muted-foreground line-through decoration-accent/60",
                    )}
                  >
                    <IngredientText ingredient={ingredient} />
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
