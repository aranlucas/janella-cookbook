"use client";

import { type ComponentProps, Suspense, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { useRecipeScale } from "@/components/recipe/recipe-scale-context";
import { RecipeScaleProvider } from "@/components/recipe/recipe-scale-provider";
import { useCookState } from "@/hooks/use-cook-timers";
import { getCookState, saveProgress } from "@/lib/cook-mode/store";
import { groupInstructions } from "@/lib/recipe-groups";
import type { RecipeWithRelations } from "@/types/recipe";
import { COOK_PARAM, CookModeContext } from "./cook-mode-context";
import { CookView } from "./cook-view";

/** Marks the history entry this page added when the cook opened cook mode from it. */
const openedHereSchema = z.object({ cookMode: z.literal(true) });

function pushCookUrl() {
  const url = new URL(window.location.href);
  url.searchParams.set(COOK_PARAM, "1");
  window.history.pushState({ cookMode: true }, "", url);
}

function leaveCookUrl() {
  // Opened from this page: go back, so Back does not then reopen cook mode.
  if (openedHereSchema.safeParse(window.history.state).success) {
    window.history.back();

    return;
  }

  const url = new URL(window.location.href);
  url.searchParams.delete(COOK_PARAM);
  window.history.replaceState(null, "", url);
}

function CookViewFromUrl(props: Omit<ComponentProps<typeof CookView>, "isOpen">) {
  return <CookView {...props} isOpen={useSearchParams().has(COOK_PARAM)} />;
}

interface CookModeProps {
  readonly recipe: RecipeWithRelations;
  readonly children: React.ReactNode;
}

/** Gives the recipe page its servings and its cooking view, and remembers both on this device. */
export function CookMode(props: CookModeProps) {
  return (
    <RecipeScaleProvider servings={props.recipe.servings}>
      <CookModeState {...props} />
    </RecipeScaleProvider>
  );
}

function CookModeState({ recipe, children }: CookModeProps) {
  const { slug } = recipe;
  const { servings, setServings } = useRecipeScale();
  const progress = useCookState().progress[slug];

  const steps = useMemo(
    () => groupInstructions(recipe.instructions).flatMap(({ items }) => items),
    [recipe.instructions],
  );

  const step = Math.min(progress?.step ?? 0, steps.length);
  const canResume = step > 0 && step < steps.length;

  // The page starts at the written servings. A cook who comes back is still making their own.
  useEffect(() => {
    const saved = getCookState().progress[slug];

    if (saved && saved.servings !== "" && saved.step < steps.length) {
      setServings(saved.servings);
    }
    // Only on arrival: afterwards the servings control on the page decides.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const controls = useMemo(
    () => ({
      resumeStep: canResume ? step + 1 : null,
      open: () => {
        saveProgress(slug, canResume ? step : 0, servings);
        pushCookUrl();
      },
      startOver: () => {
        saveProgress(slug, 0, servings);
        pushCookUrl();
      },
    }),
    [canResume, servings, slug, step],
  );

  if (steps.length === 0) {
    return children;
  }

  return (
    <CookModeContext.Provider value={controls}>
      {children}
      {/* The cached page has no query yet. Without this boundary the whole recipe would leave its HTML. */}
      <Suspense>
        <CookViewFromUrl
          recipe={recipe}
          steps={steps}
          step={step}
          onStepChange={(next) => saveProgress(slug, next, servings)}
          onClose={leaveCookUrl}
        />
      </Suspense>
    </CookModeContext.Provider>
  );
}
