"use client";

import { Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CookTimers } from "@/hooks/use-cook-timers";
import { allowAlarmSound } from "@/lib/cook-mode/alarm";
import { describeTime, type StepTimer } from "@/lib/cook-mode/step-timers";
import { isFinished, startTimer } from "@/lib/cook-mode/store";

interface StepTimerButtonsProps {
  readonly recipe: { readonly slug: string; readonly title: string };
  /** Counted from 1. */
  readonly stepNumber: number;
  readonly stepTimers: readonly StepTimer[];
  readonly cookTimers: CookTimers;
}

const ONE_MINUTE_MS = 60_000;

export function StepTimerButtons({
  recipe,
  stepNumber,
  stepTimers,
  cookTimers: { timers, now },
}: StepTimerButtonsProps) {
  if (stepTimers.length === 0) {
    return null;
  }

  const start = (timer: StepTimer, id: string) => {
    allowAlarmSound();
    startTimer(
      {
        id,
        recipeSlug: recipe.slug,
        recipeTitle: recipe.title,
        label: timer.label,
        place: `Step ${stepNumber}`,
        // "25 to 30 minutes" rings at 25, then offers the other 5.
        extendMs: timer.maxSeconds
          ? Math.max(ONE_MINUTE_MS, (timer.maxSeconds - timer.seconds) * 1000)
          : ONE_MINUTE_MS,
      },
      timer.seconds * 1000,
    );
  };

  return (
    <ul aria-label="Timers for this step" className="flex flex-wrap gap-2.5">
      {stepTimers.map((timer, index) => {
        const id = `${recipe.slug}:${stepNumber}:${index}`;
        const running = timers.some((item) => item.id === id && !isFinished(item, now));
        const time = [describeTime(timer), timer.each].filter(Boolean).join(" ");

        return (
          <li key={id} className="max-w-full">
            <Button
              variant="outline"
              disabled={running}
              focusableWhenDisabled
              onClick={() => start(timer, id)}
              className="h-auto min-h-14 max-w-full justify-start gap-3 rounded-2xl border-accent/40 px-4 py-2 text-start whitespace-normal aria-disabled:opacity-60"
            >
              <Timer className="size-6 text-accent" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-lg leading-tight font-semibold">
                  {running ? `${time} timer started` : `Start ${time}`}
                </span>
                <span className="block text-sm leading-tight font-normal text-muted-foreground">
                  {timer.label}
                </span>
              </span>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
