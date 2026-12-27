"use client";

// Type declarations for Web Speech API. lib.dom has the event, result list, result and
// alternative types. The local error event stays because its error union is wider than the DOM one
// and the switch in voice-input.tsx would otherwise fail the exhaustiveness lint.
export interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

export interface SpeechRecognition extends EventTarget {
  addEventListener(
    type: "error",
    listener: (event: SpeechRecognitionErrorEvent) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void;
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: Readonly<SpeechRecognitionEvent>) => void) | null;
  onerror: ((event: Readonly<SpeechRecognitionErrorEvent>) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognition;

// Browsers expose the Web Speech API under either name, or not at all.
interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

// Use useSyncExternalStore for browser API detection (SSR-safe)
export function subscribe() {
  // No-op: browser support doesn't change
  return () => {};
}

export function getSnapshot(): boolean {
  return getSpeechRecognition() !== null;
}

export function getServerSnapshot(): boolean {
  return false; // Assume not supported during SSR
}

export function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  const speechWindow: SpeechRecognitionWindow = window;

  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}
