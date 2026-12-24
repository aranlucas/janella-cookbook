"use client";

import { CookingPot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCookMode } from "./cook-mode-context";

interface StartCookingButtonProps {
  readonly className?: string;
  readonly variant?: "default" | "outline";
  /** Also offer to begin again when there is a step to resume. */
  readonly withStartOver?: boolean;
}

export function StartCookingButton({
  className,
  variant = "default",
  withStartOver = false,
}: StartCookingButtonProps) {
  const cookMode = useCookMode();

  if (!cookMode) {
    return null;
  }

  const { resumeStep, open, startOver } = cookMode;

  return (
    <>
      <Button variant={variant} size="lg" onClick={open} className={cn("gap-2 px-4", className)}>
        <CookingPot aria-hidden="true" />
        {resumeStep === null ? "Start cooking" : `Resume at step ${resumeStep}`}
      </Button>
      {withStartOver && resumeStep !== null && (
        <Button variant="ghost" size="lg" onClick={startOver}>
          Start over
        </Button>
      )}
    </>
  );
}
