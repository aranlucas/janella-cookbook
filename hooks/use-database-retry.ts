"use client";

import { useEffect, useState } from "react";

// Same value as DATABASE_UNAVAILABLE_DIGEST. Importing it would pull server error code into the client.
const DATABASE_UNAVAILABLE_DIGEST = "DATABASE_UNAVAILABLE";

interface RouteError extends Error {
  digest?: string;
}

function isWakingUp(error: RouteError): boolean {
  if (error.digest === DATABASE_UNAVAILABLE_DIGEST) {
    return true;
  }

  const message = error.message.toLowerCase();

  return [
    "starting up",
    "57p03",
    "database_unavailable",
    "p2039",
    "p1001",
    "can't reach database",
  ].some((fragment) => message.includes(fragment));
}

export function useDatabaseRetry(error: RouteError, reset: () => void) {
  const wakingUp = isWakingUp(error);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (wakingUp && countdown <= 0) {
      reset();
    }
  }, [countdown, reset, wakingUp]);

  useEffect(() => {
    if (!wakingUp || countdown <= 0) {
      return;
    }

    // Railway cold starts need time before another request can succeed.
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000);

    return () => clearTimeout(timer);
  }, [wakingUp, countdown]);

  return { wakingUp, countdown };
}
