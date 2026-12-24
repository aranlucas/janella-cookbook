"use client";

import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowLeft, ArrowRight, Check, ChefHat, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCookTimers, useFinishedTimers } from "@/hooks/use-cook-timers";
import { useMadeThis } from "@/hooks/use-made-this";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { matchStepIngredients } from "@/lib/cook-mode/step-ingredients";
import { findStepTimers } from "@/lib/cook-mode/step-timers";
import { cn } from "@/lib/utils";
import type { Instruction, RecipeWithRelations } from "@/types/recipe";
import { AllIngredientsSheet } from "./all-ingredients-sheet";
import { StepIngredients } from "./step-ingredients";
import { StepTimerButtons } from "./step-timer-buttons";
import { TimerAlert } from "./timer-alert";
import { TimerRow } from "./timer-row";

interface CookViewProps {
  readonly recipe: RecipeWithRelations;
  readonly steps: readonly Instruction[];
  /** One past the last step is the finish screen. */
  readonly step: number;
  readonly isOpen: boolean;
  readonly signedIn: boolean;
  readonly onStepChange: (step: number) => void;
  readonly onClose: () => void;
}

/** The recipe one step at a time, filling the screen. */
export function CookView({ isOpen, onClose, ...props }: CookViewProps) {
  const stepRef = useRef<HTMLDivElement>(null);

  useWakeLock(isOpen);

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()} disablePointerDismissal>
      <Dialog.Portal>
        <Dialog.Popup
          initialFocus={stepRef}
          className="no-print fixed inset-0 z-50 flex h-dvh flex-col bg-background outline-none motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0"
        >
          <CookSteps {...props} onClose={onClose} stepRef={stepRef} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface CookStepsProps extends Omit<CookViewProps, "isOpen"> {
  readonly stepRef: React.RefObject<HTMLDivElement | null>;
}

/** Imported steps are often whole paragraphs. One sentence per line is easier to find again. */
function splitSentences(written: string): readonly string[] {
  // Keep "1 1/2" on one line: "1" at the end of a line reads as the whole amount.
  const text = written.replaceAll(/(\d) (?=\d+[/⁄]\d|[¼-¾⅐-⅞])/g, "$1\u00A0");

  if (!("Segmenter" in Intl)) {
    return [text];
  }

  return Array.from(
    new Intl.Segmenter("en", { granularity: "sentence" }).segment(text),
    ({ segment }) => segment.trim(),
  ).filter(Boolean);
}

/** As large as the step allows, so most fit a phone without scrolling. */
function textSize(text: string): string {
  if (text.length < 120) {
    return "text-3xl leading-snug sm:text-4xl sm:leading-snug";
  }

  return text.length < 300
    ? "text-2xl leading-snug sm:text-3xl sm:leading-snug"
    : "text-xl leading-snug sm:text-2xl sm:leading-snug";
}

function CookSteps({
  recipe,
  steps,
  step,
  signedIn,
  onStepChange,
  onClose,
  stepRef,
}: CookStepsProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cookTimers = useCookTimers();
  const finished = useFinishedTimers(cookTimers);

  const stepIngredients = useMemo(
    () => matchStepIngredients(steps, recipe.ingredients),
    [steps, recipe.ingredients],
  );

  const current = steps.at(step);
  const isFinish = step === steps.length;
  const group = current?.group?.trim().replace(/:$/, "");
  const used = new Set(stepIngredients[step]);

  const otherSteps = new Map(
    [...used].map((id) => [
      id,
      stepIngredients.flatMap((ids, index) =>
        index !== step && ids.includes(id) ? [index + 1] : [],
      ),
    ]),
  );

  const stepTimers = useMemo(
    () => (current ? findStepTimers(current.text, current.duration) : []),
    [current],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [step]);

  const goTo = (next: number) => {
    if (next < 0 || next > steps.length) {
      return;
    }

    onStepChange(next);

    // Next is gone from the finish screen, so keyboard focus needs somewhere to land.
    if (next === steps.length) {
      stepRef.current?.focus();
    }
  };

  const onArrowKey = useEffectEvent((event: KeyboardEvent) => {
    const inSheet =
      event.target instanceof Element && event.target.closest("[data-slot=sheet-content]");

    if (inSheet || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }

    if (event.key === "ArrowRight") {
      goTo(step + 1);
    } else if (event.key === "ArrowLeft") {
      goTo(step - 1);
    }
  });

  // On the window, so the keys work wherever focus is, for example after a timer row disappears.
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onArrowKey(event);
    window.addEventListener("keydown", listener);

    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <>
      <header className="border-be border-border/70 px-4 py-3 sm:px-6 short:py-1.5">
        <div className="flex items-center gap-3">
          <Dialog.Title className="min-w-0 flex-1 truncate font-display text-xl font-semibold md:text-2xl">
            {recipe.title}
          </Dialog.Title>
          <AllIngredientsSheet ingredients={recipe.ingredients} />
          <Dialog.Close
            render={<Button variant="ghost" className="size-11" aria-label="Leave cook mode" />}
          >
            <X className="size-6" aria-hidden="true" />
          </Dialog.Close>
        </div>
        <div
          role="progressbar"
          aria-label="Recipe progress"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={Math.min(step + 1, steps.length)}
          aria-valuetext={isFinish ? "Finished" : `Step ${step + 1} of ${steps.length}`}
          className="mbs-3 flex gap-1 short:mbs-1.5"
        >
          {steps.map((item, index) => (
            <span
              key={item.id}
              className={cn(
                "h-1.5 flex-1 rounded-full bg-muted transition-colors motion-reduce:transition-none",
                index < step && "bg-accent",
                index === step && "bg-primary",
              )}
            />
          ))}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div
            className={cn(
              "mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 sm:px-6 sm:py-8 short:py-3",
              used.size > 0 ? "cook-step-grid lg:gap-10" : "grid-cols-1",
            )}
          >
            <div className="flex flex-col gap-6">
              {/* Moving between steps rewrites this region, which reads the new step aloud. */}
              <div
                ref={stepRef}
                tabIndex={-1}
                aria-live="polite"
                aria-atomic
                className="outline-none"
              >
                {current ? (
                  <div
                    key={current.id}
                    className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2"
                  >
                    <h2 className="mbe-3 flex flex-wrap items-baseline gap-x-3 font-display text-2xl font-semibold text-primary">
                      Step {step + 1} of {steps.length}
                      {group && <span className="text-xl text-muted-foreground">{group}</span>}
                    </h2>
                    <div className={cn("flex flex-col gap-3", textSize(current.text))}>
                      {splitSentences(current.text).map((sentence, index) => (
                        // oxlint-disable-next-line react/no-array-index-key -- Sentences never move within a step.
                        <p key={index} className="leading-snug wrap-anywhere">
                          {sentence}
                        </p>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="py-6 text-center sm:py-12">
                    <h2 className="font-display text-4xl font-semibold sm:text-5xl md:text-5xl">
                      That’s every step
                    </h2>
                    <p className="mbs-3 text-xl text-muted-foreground">
                      {cookTimers.timers.length > 0
                        ? "Your timers are still going below."
                        : "Time to eat."}
                    </p>
                  </div>
                )}
              </div>
              {current ? (
                <StepTimerButtons
                  recipe={recipe}
                  stepNumber={step + 1}
                  stepTimers={stepTimers}
                  cookTimers={cookTimers}
                />
              ) : (
                <FinishActions recipeId={recipe.id} signedIn={signedIn} />
              )}
            </div>
            <StepIngredients
              ingredients={recipe.ingredients.filter(({ id }) => used.has(id))}
              otherSteps={otherSteps}
            />
          </div>
        </div>

        <footer className="border-bs border-border/70 px-4 pbs-3 pbe-4 sm:px-6 short:py-2">
          <div className="mx-auto max-w-6xl">
            <TimerAlert finished={finished} />
            {cookTimers.timers.length > 0 && (
              <ul
                aria-label="Timers"
                className="mbe-3 grid max-h-40 grid-cols-1 gap-2 overflow-y-auto md:grid-cols-2 short:mbe-2"
              >
                {cookTimers.timers.map((timer) => (
                  <li key={timer.id}>
                    <TimerRow
                      timer={timer}
                      now={cookTimers.now}
                      onRemoved={() => stepRef.current?.focus()}
                      detail={
                        timer.recipeSlug === recipe.slug
                          ? timer.place
                          : `${timer.place}, ${timer.recipeTitle}`
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
            <div className="grid cook-nav-grid gap-3">
              <Button
                variant="outline"
                aria-keyshortcuts="ArrowLeft"
                disabled={step === 0}
                focusableWhenDisabled
                onClick={() => goTo(step - 1)}
                className="h-16 gap-2 rounded-2xl text-lg aria-disabled:opacity-50 short:h-12"
              >
                <ArrowLeft className="size-6" aria-hidden="true" />
                <span className="max-sm:sr-only">Previous</span>
              </Button>
              {isFinish ? (
                <Button
                  variant="secondary"
                  onClick={onClose}
                  className="h-16 rounded-2xl text-xl font-semibold short:h-12"
                >
                  Back to recipe
                </Button>
              ) : (
                <Button
                  aria-keyshortcuts="ArrowRight"
                  onClick={() => goTo(step + 1)}
                  className="h-16 gap-2 rounded-2xl text-xl font-semibold short:h-12"
                >
                  {step === steps.length - 1 ? "Finish" : "Next"}
                  <ArrowRight className="size-6" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}

interface FinishActionsProps {
  readonly recipeId: string;
  readonly signedIn: boolean;
}

/** Only members can record a cook, so visitors just finish. */
function FinishActions({ recipeId, signedIn }: FinishActionsProps) {
  const { markCooked, isSaving, isRecorded } = useMadeThis(recipeId);

  if (!signedIn) {
    return null;
  }

  return (
    <Button
      onClick={markCooked}
      disabled={isSaving || isRecorded}
      focusableWhenDisabled
      className="mx-auto h-16 gap-3 rounded-2xl px-8 text-xl font-semibold aria-disabled:opacity-70"
    >
      {isRecorded ? (
        <Check className="size-6" aria-hidden="true" />
      ) : (
        <ChefHat className="size-6" aria-hidden="true" />
      )}
      {isRecorded ? "Added to the count" : "I Made This"}
    </Button>
  );
}
