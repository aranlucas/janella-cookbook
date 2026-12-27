import { AppError } from "./app-error";

/**
 * Production builds replace a server error's message with a hash in the browser. Next.js keeps a
 * digest that is already set, so this fixed value lets the error page recognise a waking database.
 */
export const DATABASE_UNAVAILABLE_DIGEST = "DATABASE_UNAVAILABLE";

export class DatabaseUnavailableError extends AppError {
  readonly digest = DATABASE_UNAVAILABLE_DIGEST;

  constructor(message = "Database is starting up — please retry in a few seconds") {
    super(message, "DATABASE_UNAVAILABLE", 503, { retryable: true });
    this.name = "DatabaseUnavailableError";
  }
}
