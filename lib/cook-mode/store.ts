"use client";

import { z } from "zod";

/**
 * Where each cook is in a recipe, and their running timers. Kept in localStorage on this device, so
 * a reload, a closed tab or another page loses neither.
 */

const STORE_KEY = "janella_cook_mode";

/** Yesterday's half-finished recipe should not offer to resume, or ring. */
const FORGET_AFTER_MS = 12 * 60 * 60 * 1000;

const progressSchema = z.object({
  /** Index of the step on screen. One past the last step is the finish screen. */
  step: z.number().int().min(0),
  servings: z.string(),
  updatedAt: z.number(),
});

const timerSchema = z.object({
  id: z.string(),
  recipeSlug: z.string(),
  recipeTitle: z.string(),
  /** What it is for: "Simmer the sauce". */
  label: z.string(),
  /** Where it was started: "Step 3". */
  place: z.string(),
  /** The clock time it rings at. Time left is always worked out from this, never counted down. */
  endsAt: z.number(),
  /** While paused, the clock time it was paused at. */
  pausedAt: z.number().nullable(),
  /** How much to add when the food needs longer. */
  extendMs: z.number().positive(),
});

const cookStateSchema = z.object({
  progress: z.record(z.string(), progressSchema),
  timers: z.array(timerSchema),
});

export type CookProgress = Readonly<z.infer<typeof progressSchema>>;

export type CookTimer = Readonly<z.infer<typeof timerSchema>>;

export interface CookState {
  readonly progress: Readonly<Record<string, CookProgress>>;
  readonly timers: readonly CookTimer[];
}

const EMPTY: CookState = { progress: {}, timers: [] };

let cachedRaw: string | null = null;

let cachedState = EMPTY;

let memoryOnly = false;

const listeners = new Set<() => void>();

function forgetOld(state: CookState): CookState {
  const oldest = Date.now() - FORGET_AFTER_MS;

  return {
    progress: Object.fromEntries(
      Object.entries(state.progress).filter(([, { updatedAt }]) => updatedAt > oldest),
    ),
    timers: state.timers.filter((timer) => (timer.pausedAt ?? timer.endsAt) > oldest),
  };
}

function parse(raw: string | null): CookState {
  try {
    const result = cookStateSchema.safeParse(JSON.parse(raw ?? "null"));

    return result.success ? forgetOld(result.data) : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function getCookState(): CookState {
  if (typeof window === "undefined" || memoryOnly) {
    return cachedState;
  }

  try {
    const raw = localStorage.getItem(STORE_KEY);

    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedState = parse(raw);
    }
  } catch {
    // Storage can be blocked. Cook mode then remembers only until the page closes.
  }

  return cachedState;
}

export function getServerCookState(): CookState {
  return EMPTY;
}

function update(change: (state: CookState) => CookState): void {
  const state = change(getCookState());
  const raw = JSON.stringify(state);

  try {
    localStorage.setItem(STORE_KEY, raw);
  } catch {
    memoryOnly = true;
  }

  cachedRaw = raw;
  cachedState = state;

  for (const listener of listeners) {
    listener();
  }
}

export function subscribeCookState(listener: () => void): () => void {
  // Another tab of the same cookbook changed it.
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORE_KEY || event.key === null) {
      listener();
    }
  };

  listeners.add(listener);
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveProgress(recipeSlug: string, step: number, servings: string): void {
  update((state) => ({
    ...state,
    progress: { ...state.progress, [recipeSlug]: { step, servings, updatedAt: Date.now() } },
  }));
}

/** Starting a timer that already exists starts it again from the top. */
export function startTimer(
  timer: Omit<CookTimer, "endsAt" | "pausedAt">,
  durationMs: number,
): void {
  const started = { ...timer, endsAt: Date.now() + durationMs, pausedAt: null };

  update((state) => ({
    ...state,
    timers: [...state.timers.filter(({ id }) => id !== timer.id), started],
  }));
}

function changeTimer(id: string, change: (timer: CookTimer) => CookTimer): void {
  update((state) => ({
    ...state,
    timers: state.timers.map((timer) => (timer.id === id ? change(timer) : timer)),
  }));
}

export function pauseTimer(id: string): void {
  changeTimer(id, (timer) => ({ ...timer, pausedAt: timer.pausedAt ?? Date.now() }));
}

export function resumeTimer(id: string): void {
  changeTimer(id, (timer) =>
    timer.pausedAt === null
      ? timer
      : { ...timer, endsAt: timer.endsAt + Date.now() - timer.pausedAt, pausedAt: null },
  );
}

/** Give a finished timer more time, from now. */
export function extendTimer(id: string): void {
  changeTimer(id, (timer) => ({ ...timer, endsAt: Date.now() + timer.extendMs, pausedAt: null }));
}

export function removeTimer(id: string): void {
  update((state) => ({ ...state, timers: state.timers.filter((timer) => timer.id !== id) }));
}

export function timeLeft(timer: CookTimer, now: number): number {
  return Math.max(0, timer.endsAt - (timer.pausedAt ?? now));
}

export function isFinished(timer: CookTimer, now: number): boolean {
  return timer.pausedAt === null && timer.endsAt <= now;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** "4:05", "1:02:30". Rounded up, so a timer reads 0:01 until it rings. */
export function formatCountdown(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}`
    : `${minutes}:${pad(seconds % 60)}`;
}
