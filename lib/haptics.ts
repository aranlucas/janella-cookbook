type HapticPattern = "light" | "medium" | "success";

const patterns: Record<HapticPattern, number | number[]> = {
  light: 10,
  medium: 25,
  success: [50, 50, 50],
};

/** Vibrates where the Vibration API is available, and does nothing elsewhere. */
export function haptic(pattern: HapticPattern): void {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) {
    return;
  }

  try {
    navigator.vibrate(patterns[pattern]);
  } catch {
    /* Feedback is optional. */
  }
}
