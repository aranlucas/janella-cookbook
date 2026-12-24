"use client";

import { haptic } from "@/lib/haptics";

let audio: AudioContext | null = null;

/**
 * Browsers allow sound only after a tap or key press, so call this from one. Where sound is blocked
 * or missing, the visible alert still shows.
 */
export function allowAlarmSound(): void {
  try {
    audio ??= new AudioContext();

    if (audio.state !== "running") {
      audio.resume().catch(() => {});
    }
  } catch {
    // No Web Audio in this browser.
  }
}

/** Three short, rising notes. Made here, so the alarm needs no download. */
export function playAlarm(): void {
  // Vibration needs an earlier tap too. Without one the browser logs an error on every ring.
  if (navigator.userActivation?.hasBeenActive ?? true) {
    haptic("success");
  }

  if (audio?.state !== "running") {
    return;
  }

  for (const [index, frequency] of [660, 880, 1100].entries()) {
    const start = audio.currentTime + index * 0.22;
    const note = audio.createOscillator();
    const volume = audio.createGain();

    note.type = "triangle";
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.5, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + 0.21);
  }
}
