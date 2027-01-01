"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useCookTimers, useFinishedTimers } from "@/hooks/use-cook-timers";
import { allowAlarmSound, playAlarm } from "@/lib/cook-mode/alarm";
import { COOK_PARAM } from "./cook-mode-context";
import { TimerAlert } from "./timer-alert";
import { TimerRow } from "./timer-row";

const RING_EVERY_MS = 3000;

/** Long enough to get back to the kitchen. The alert stays until someone presses Done. */
const RING_FOR_MS = 60_000;

/**
 * Rings for finished timers and shows the next one on every page, so asking the assistant or
 * checking the shopping list does not burn the onions. Cook mode shows its own list instead.
 */
export function TimerDock() {
  const cookTimers = useCookTimers();
  const { timers, now } = cookTimers;
  const finished = useFinishedTimers(cookTimers);
  const ringing = finished.some((timer) => now - timer.endsAt < RING_FOR_MS);
  const hasTimers = timers.length > 0;
  const inCookMode = useSearchParams().has(COOK_PARAM);

  useEffect(() => {
    if (!hasTimers) {
      return;
    }

    // A reload takes away the permission to make sound until the next tap or key press.
    window.addEventListener("pointerup", allowAlarmSound);
    window.addEventListener("keydown", allowAlarmSound);

    return () => {
      window.removeEventListener("pointerup", allowAlarmSound);
      window.removeEventListener("keydown", allowAlarmSound);
    };
  }, [hasTimers]);

  useEffect(() => {
    if (!ringing) {
      return;
    }

    playAlarm();
    const interval = setInterval(playAlarm, RING_EVERY_MS);

    return () => clearInterval(interval);
  }, [ringing]);

  if (!hasTimers || inCookMode) {
    return null;
  }

  const [next, ...others] = timers;

  return (
    <aside
      aria-label="Cooking timers"
      className="no-print fixed inset-x-3 inset-bs-16 z-40 rounded-2xl shadow-lg timer-dock-anchor sm:inset-s-auto sm:inset-bs-20 sm:w-96"
    >
      <TimerAlert finished={finished} />
      <TimerRow
        timer={next}
        now={now}
        href={`/recipe/${next.recipeSlug}?${COOK_PARAM}=1`}
        detail={others.length > 0 ? `${others.length} more, ${next.recipeTitle}` : next.recipeTitle}
      />
    </aside>
  );
}
