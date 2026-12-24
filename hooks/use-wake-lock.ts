"use client";

import { useEffect } from "react";

/**
 * Keeps the screen on while `active`. The browser drops the lock whenever the tab is hidden, so it is
 * asked for again on return. Browsers without the API, or that refuse it, behave as usual.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) {
      return;
    }

    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    const request = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) {
        return;
      }

      try {
        const granted = await navigator.wakeLock.request("screen");

        if (stopped) {
          await granted.release();
        } else {
          lock = granted;
        }
      } catch {
        // Refused, for example in battery saver. Asked again when the tab is next shown.
      }
    };

    const onVisibilityChange = () => {
      request().catch(() => {});
    };

    onVisibilityChange();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
