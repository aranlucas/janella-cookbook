"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  getCookState,
  getServerCookState,
  isFinished,
  subscribeCookState,
  type CookState,
  type CookTimer,
} from "@/lib/cook-mode/store";

const TICK_MS = 250;

function subscribeClock(onTick: () => void): () => void {
  const interval = setInterval(onTick, TICK_MS);
  // Hidden tabs tick slowly. Catch up as soon as the cook looks.
  document.addEventListener("visibilitychange", onTick);

  return () => {
    clearInterval(interval);
    document.removeEventListener("visibilitychange", onTick);
  };
}

const ignoreClock = () => () => {};

const readClock = () => Math.ceil(Date.now() / TICK_MS) * TICK_MS;

export function useCookState(): CookState {
  return useSyncExternalStore(subscribeCookState, getCookState, getServerCookState);
}

export interface CookTimers {
  /** Finished first, then by which rings next. Paused ones come last. */
  readonly timers: readonly CookTimer[];
  readonly now: number;
}

/** Every timer on this device, with a clock that ticks only while there are some. */
export function useCookTimers(): CookTimers {
  const { timers } = useCookState();

  const now = useSyncExternalStore(
    timers.length > 0 ? subscribeClock : ignoreClock,
    readClock,
    () => 0,
  );

  return useMemo(() => {
    const rank = (timer: CookTimer) => (timer.pausedAt === null ? timer.endsAt : Infinity);

    return { timers: timers.toSorted((a, b) => (rank(a) < rank(b) ? -1 : 1)), now };
  }, [timers, now]);
}

export function useFinishedTimers({ timers, now }: CookTimers): readonly CookTimer[] {
  return timers.filter((timer) => isFinished(timer, now));
}
