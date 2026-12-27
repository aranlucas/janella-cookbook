"use client";

import { ShoppingCart, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useShoppingList } from "@/components/providers/session-context";

export function ShoppingListDrawer() {
  const { items, toggle, remove, clear, clearChecked, count } = useShoppingList();

  const checkedCount = items.filter((i) => i.checked).length;

  // A Map, not an object: a recipe titled "constructor" must not collide with Object.prototype.
  const grouped = items.reduce((acc, item) => {
    const key = item.recipeTitle ?? "Other";
    const group = acc.get(key) ?? [];

    group.push(item);
    acc.set(key, group);

    return acc;
  }, new Map<string, (typeof items)[number][]>());

  return (
    <Sheet>
      <SheetTrigger
        className="relative inline-flex size-9 items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label="Shopping list"
      >
        <ShoppingCart className="size-5" />
        {count > 0 && (
          <span className="absolute -inset-e-1 -inset-bs-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground">
            {count}
          </span>
        )}
      </SheetTrigger>

      <SheetContent side="right" className="flex flex-col">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 font-display text-2xl font-semibold">
            <ShoppingCart className="size-5" />
            Shopping List
            {items.length > 0 && (
              <Badge variant="outline" className="ms-auto font-sans text-xs">
                {checkedCount}/{items.length}
              </Badge>
            )}
          </SheetTitle>
          <SheetDescription>Session-scoped — clears when you close this tab.</SheetDescription>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
            <ShoppingCart className="size-10 opacity-30" />
            <p className="text-sm">Your shopping list is empty.</p>
            <p className="text-xs">Add ingredients from any recipe page.</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4">
            {[...grouped].map(([recipeName, groupItems]) => (
              <div key={recipeName} className="mbe-4">
                <h4 className="mbe-2 font-sans text-sm font-semibold tracking-normal text-foreground">
                  {recipeName}
                </h4>
                <ul className="flex flex-col gap-1.5">
                  {groupItems.map((item) => (
                    <li
                      key={item.id}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                        item.checked ? "bg-muted/40 text-muted-foreground" : "hover:bg-muted/30",
                      )}
                    >
                      <Checkbox
                        aria-label={`Check ${item.name}`}
                        checked={item.checked}
                        onCheckedChange={() => toggle(item.id)}
                      />
                      <button
                        type="button"
                        className={cn(
                          "flex-1 cursor-pointer text-start select-none",
                          item.checked && "line-through opacity-60",
                        )}
                        onClick={() => toggle(item.id)}
                      >
                        {item.quantity && <span className="font-medium">{item.quantity} </span>}
                        {item.unit && <span className="text-muted-foreground">{item.unit} </span>}
                        {item.name}
                        {item.notes && (
                          <span className="text-muted-foreground"> ({item.notes})</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(item.id)}
                        className="shrink-0 rounded p-0.5 text-muted-foreground/60 hover:text-destructive"
                        aria-label={`Remove ${item.name}`}
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {items.length > 0 && (
          <SheetFooter className="border-bs">
            <div className="flex w-full gap-2">
              {checkedCount > 0 && (
                <Button variant="outline" size="sm" onClick={clearChecked} className="flex-1">
                  <Trash2 className="me-1.5 size-3.5" />
                  Clear checked ({checkedCount})
                </Button>
              )}
              <Button variant="destructive" size="sm" onClick={clear} className="flex-1">
                <Trash2 className="me-1.5 size-3.5" />
                Clear all
              </Button>
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
