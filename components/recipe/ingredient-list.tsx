"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { scaleQuantity } from "@/lib/scale-recipe";
import { cn } from "@/lib/utils";
import { useRecipeScale } from "./recipe-scale-context";
import type { Ingredient } from "@/types/recipe";

interface IngredientListProps {
  readonly ingredients: readonly Ingredient[];
  readonly className?: string;
}

export function IngredientList({ ingredients, className }: IngredientListProps) {
  const { factor } = useRecipeScale();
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

  const groupedIngredients = new Map<string, Ingredient[]>();

  for (const ing of ingredients) {
    const group = ing.group?.trim() ?? "";
    const items = groupedIngredients.get(group) ?? [];
    items.push(ing);
    groupedIngredients.set(group, items);
  }

  const groups = [...groupedIngredients.entries()];

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      {groups.map(([groupName, groupIngredients]) => (
        <div key={groupName || "ungrouped"}>
          {groupName && (
            <h3 className="mbe-1 font-sans text-sm font-semibold tracking-normal text-foreground">
              {groupName}
            </h3>
          )}
          <ul>
            {groupIngredients.map((ingredient) => {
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
                    {ingredient.quantity && (
                      <span className="font-semibold">
                        {scaleQuantity(ingredient.quantity, factor)}{" "}
                      </span>
                    )}
                    {ingredient.unit && <span className="font-semibold">{ingredient.unit} </span>}
                    <span>{ingredient.name}</span>
                    {ingredient.notes && (
                      <span className="text-muted-foreground">, {ingredient.notes}</span>
                    )}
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
