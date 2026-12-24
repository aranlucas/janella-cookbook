import { afterEach, beforeEach, expect, test, vi } from "vitest";

const MINUTE = 60_000;

const simmer = {
  id: "soup:3:0",
  recipeSlug: "soup",
  recipeTitle: "Soup",
  label: "Simmer",
  place: "Step 3",
  extendMs: MINUTE,
};

/** A fresh copy of the module, as after a reload. Storage stays. */
function openPage() {
  vi.resetModules();

  return import("@/lib/cook-mode/store");
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date("2026-01-01T12:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("a timer keeps the right time through a reload", async () => {
  const before = await openPage();
  before.startTimer(simmer, 10 * MINUTE);
  before.saveProgress("soup", 2, "6");

  vi.advanceTimersByTime(4 * MINUTE);
  const after = await openPage();
  const { progress, timers } = after.getCookState();

  expect(after.timeLeft(timers[0], Date.now())).toBe(6 * MINUTE);
  expect(progress.soup).toMatchObject({ step: 2, servings: "6" });

  vi.advanceTimersByTime(6 * MINUTE);
  expect(after.isFinished(timers[0], Date.now())).toBe(true);
});

test("a paused timer loses no time, and a finished one can run longer", async () => {
  const store = await openPage();
  const current = () => store.getCookState().timers[0];

  store.startTimer(simmer, 10 * MINUTE);
  vi.advanceTimersByTime(MINUTE);
  store.pauseTimer(simmer.id);
  vi.advanceTimersByTime(30 * MINUTE);
  expect(store.isFinished(current(), Date.now())).toBe(false);
  expect(store.timeLeft(current(), Date.now())).toBe(9 * MINUTE);

  store.resumeTimer(simmer.id);
  vi.advanceTimersByTime(8 * MINUTE);
  expect(store.timeLeft(current(), Date.now())).toBe(MINUTE);

  vi.advanceTimersByTime(5 * MINUTE);
  store.extendTimer(simmer.id);
  expect(store.timeLeft(current(), Date.now())).toBe(MINUTE);
});

test("yesterday's cooking is forgotten", async () => {
  const before = await openPage();
  before.startTimer(simmer, MINUTE);
  before.saveProgress("soup", 2, "4");

  vi.advanceTimersByTime(24 * 60 * MINUTE);
  const after = await openPage();

  expect(after.getCookState()).toEqual({ progress: {}, timers: [] });
});

test("cooking works when storage is blocked or unreadable", async () => {
  localStorage.setItem("janella_cook_mode", '{"timers":"broken"}');
  const store = await openPage();
  expect(store.getCookState().timers).toEqual([]);

  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  store.startTimer(simmer, MINUTE);
  expect(store.getCookState().timers).toHaveLength(1);
});

test("a countdown shows the last second until it rings", async () => {
  const { formatCountdown } = await openPage();

  expect([200, 65_000, 3_750_000, 0].map(formatCountdown)).toEqual([
    "0:01",
    "1:05",
    "1:02:30",
    "0:00",
  ]);
});
