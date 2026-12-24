import type { CookTimer } from "@/lib/cook-mode/store";

interface TimerAlertProps {
  readonly finished: readonly CookTimer[];
}

/** Announces finished timers. The rows are not a live region: they change every second. */
export function TimerAlert({ finished }: TimerAlertProps) {
  return (
    <p role="alert" className="sr-only">
      {finished.map((timer) => `Time’s up: ${timer.label}, ${timer.place}.`).join(" ")}
    </p>
  );
}
