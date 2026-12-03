import { AppError } from "./app-error";

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to do that.") {
    super(message, "FORBIDDEN", 403);
    this.name = "ForbiddenError";
  }
}
