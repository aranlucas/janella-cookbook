"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_SERVINGS } from "@/lib/scale-recipe";
import { useRecipeScale } from "./recipe-scale-context";

/** Changes the servings for this visit only. The saved recipe stays as written. */
export function ServingsControl() {
  const { factor, base, servings, setServings } = useRecipeScale();

  if (base === null) {
    return null;
  }

  const current = base * factor;
  const typed = Number(servings);

  const outOfRange =
    servings.trim() !== "" && (Number.isNaN(typed) || typed <= 0 || typed > MAX_SERVINGS);

  return (
    <div className="no-print mbe-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="recipe-servings" className="me-1">
          Servings
        </Label>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Fewer servings"
          disabled={current <= 1}
          onClick={() => setServings(String(Math.max(1, Math.ceil(current) - 1)))}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Input
          id="recipe-servings"
          type="number"
          inputMode="decimal"
          min={0}
          max={MAX_SERVINGS}
          step="any"
          aria-invalid={outOfRange || undefined}
          aria-describedby={outOfRange ? "recipe-servings-hint" : undefined}
          value={servings}
          onChange={(event) => setServings(event.target.value)}
          className="h-10 w-20 text-center"
        />
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="More servings"
          disabled={current >= MAX_SERVINGS}
          onClick={() => setServings(String(Math.min(MAX_SERVINGS, Math.floor(current) + 1)))}
        >
          <Plus aria-hidden="true" />
        </Button>
        {servings !== String(base) && (
          <Button variant="ghost" size="lg" onClick={() => setServings(String(base))}>
            Reset
          </Button>
        )}
      </div>
      {outOfRange && (
        <p id="recipe-servings-hint" className="text-sm text-destructive">
          Enter between 1 and {MAX_SERVINGS} servings. Amounts show the original recipe until then.
        </p>
      )}
      {factor !== 1 && (
        <p className="text-sm text-muted-foreground">
          Amounts are rounded. Steps and times are for the original recipe.
        </p>
      )}
    </div>
  );
}
