"use client";

import { useRef } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { Check, Pause, Play, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  extendTimer,
  formatCountdown,
  isFinished,
  pauseTimer,
  removeTimer,
  resumeTimer,
  timeLeft,
  type CookTimer,
} from "@/lib/cook-mode/store";
import { cn, formatMinutes } from "@/lib/utils";

interface TimerRowProps {
  readonly timer: CookTimer;
  readonly now: number;
  /** Where the timer belongs, under its label. */
  readonly detail: string;
  /** Links the label back to cook mode, for pages outside it. */
  readonly href?: string;
  /** Called once the row is gone, to give keyboard focus somewhere to go. */
  readonly onRemoved?: () => void;
}

function describeFinish(timer: CookTimer, now: number): string {
  const minutes = Math.floor((now - timer.endsAt) / 60_000);

  return minutes > 0 ? `Done ${formatMinutes(minutes)} ago` : "Time’s up";
}

export function TimerRow({ timer, now, detail, href, onRemoved }: TimerRowProps) {
  const finished = isFinished(timer, now);
  const paused = timer.pausedAt !== null;
  const extra = Math.round(timer.extendMs / 60_000);
  const actionsRef = useRef<HTMLDivElement>(null);

  // Each press swaps the buttons, which would drop keyboard focus. Keep it on the main one.
  const act = (change: (id: string) => void) => {
    flushSync(() => change(timer.id));
    const main = actionsRef.current?.querySelector<HTMLButtonElement>("button:last-of-type");

    if (main) {
      main.focus();
    } else {
      onRemoved?.();
    }
  };

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-border bg-card py-1.5 ps-4 pe-1.5",
        finished && "border-highlight bg-highlight text-highlight-foreground",
      )}
    >
      {!finished && (
        <p
          className={cn(
            "shrink-0 font-display text-2xl leading-none font-semibold tabular-nums",
            paused && "text-muted-foreground",
          )}
        >
          {formatCountdown(timeLeft(timer, now))}
        </p>
      )}
      <div className="min-w-0 flex-1 leading-tight">
        {href ? (
          <Link
            href={href}
            className="block truncate py-0.5 font-medium underline decoration-current/40 underline-offset-4"
          >
            {timer.label}
          </Link>
        ) : (
          <p className="truncate leading-tight font-medium">{timer.label}</p>
        )}
        <p className="truncate text-sm leading-tight">
          {finished ? <strong>{describeFinish(timer, now)}</strong> : paused && "Paused"}
          {(finished || paused) && " · "}
          {detail}
        </p>
      </div>
      <div ref={actionsRef} className="flex shrink-0 gap-1.5">
        {finished && (
          <>
            <Button
              variant="ghost"
              className="h-11 gap-1 px-2.5 hover:bg-foreground/10"
              aria-label={`${extra} more min for ${timer.label}`}
              onClick={() => act(extendTimer)}
            >
              <Plus aria-hidden="true" />
              {extra} min
            </Button>
            <Button
              className="h-11 gap-1 bg-rustic-charcoal px-3 text-white hover:bg-rustic-charcoal/85"
              aria-label={`Done with ${timer.label}`}
              onClick={() => act(removeTimer)}
            >
              <Check aria-hidden="true" />
              Done
            </Button>
          </>
        )}
        {paused && (
          <>
            <Button
              variant="ghost"
              className="size-11"
              aria-label={`Remove timer for ${timer.label}`}
              onClick={() => act(removeTimer)}
            >
              <X className="size-5" aria-hidden="true" />
            </Button>
            <Button
              className="size-11"
              aria-label={`Resume timer for ${timer.label}`}
              onClick={() => act(resumeTimer)}
            >
              <Play className="size-5" aria-hidden="true" />
            </Button>
          </>
        )}
        {!finished && !paused && (
          <Button
            variant="ghost"
            className="size-11"
            aria-label={`Pause timer for ${timer.label}`}
            onClick={() => act(pauseTimer)}
          >
            <Pause className="size-5" aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}
