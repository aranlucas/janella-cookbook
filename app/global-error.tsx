"use client";

import { useDatabaseRetry } from "@/hooks/use-database-retry";

type GlobalErrorProps = {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const { wakingUp, countdown } = useDatabaseRetry(error, reset);

  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
          <span className={wakingUp ? "mbe-4 animate-pulse text-5xl" : "mbe-4 text-5xl"}>
            {wakingUp ? "☕" : "🍳"}
          </span>
          <h1 className="mbe-2 font-serif text-2xl font-bold text-foreground">
            {wakingUp ? "Waking up the kitchen..." : "Something went wrong"}
          </h1>
          <p className="mbe-6 max-w-md text-sm text-muted-foreground">
            {wakingUp
              ? `The database is starting up — retrying automatically in ${countdown}s.`
              : "We hit an unexpected error loading this page. This is usually temporary."}
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90"
          >
            {wakingUp ? "Retry now" : "Try again"}
          </button>
          {wakingUp ? (
            <p className="mbs-4 text-xs text-muted-foreground">Code: 57P03</p>
          ) : (
            error.digest && (
              <p className="mbs-4 text-xs text-muted-foreground">Error ID: {error.digest}</p>
            )
          )}
        </div>
      </body>
    </html>
  );
}
