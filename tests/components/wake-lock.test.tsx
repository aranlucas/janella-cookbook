import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useWakeLock } from "@/hooks/use-wake-lock";

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "wakeLock");
});

function makeLock() {
  const lock = { released: false, release: vi.fn(() => Promise.resolve()) };

  return lock;
}

// Browsers release the lock whenever the tab is hidden, so one request at the start is not enough.
test("the screen lock is taken again when the tab returns, and dropped on leaving", async () => {
  const locks = [makeLock(), makeLock()];
  const request = vi.fn(() => Promise.resolve(locks[request.mock.calls.length - 1]));
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });

  const { unmount } = renderHook(() => useWakeLock(true));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

  locks[0].released = true;
  document.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));

  await Promise.resolve();
  unmount();
  expect(locks[1].release).toHaveBeenCalledTimes(1);

  document.dispatchEvent(new Event("visibilitychange"));
  expect(request).toHaveBeenCalledTimes(2);
});

test("a browser without screen locks, or one that refuses, is left alone", async () => {
  expect(() => renderHook(() => useWakeLock(true))).not.toThrow();

  const request = vi.fn(() => Promise.reject(new Error("battery saver")));
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  renderHook(() => useWakeLock(true));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
});
