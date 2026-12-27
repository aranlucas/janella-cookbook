/**
 * Haptic feedback utilities for mobile interactions
 * Uses the Vibration API when available
 */

type HapticPattern = "light" | "medium" | "success";

const patterns: Record<HapticPattern, number | number[]> = {
  light: 10,
  medium: 25,
  success: [50, 50, 50],
};

/**
 * Check if haptic feedback is supported
 */
export function isHapticsSupported(): boolean {
  return typeof navigator !== "undefined" && "vibrate" in navigator;
}

/**
 * Trigger haptic feedback
 * @param pattern - The type of haptic feedback
 * @returns true if vibration was triggered, false otherwise
 */
export function haptic(pattern: HapticPattern = "medium"): boolean {
  if (!isHapticsSupported()) {
    return false;
  }

  try {
    return navigator.vibrate(patterns[pattern]);
  } catch {
    return false;
  }
}
