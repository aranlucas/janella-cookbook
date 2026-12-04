import { AppError } from "./app-error";

export class SignInRequiredError extends AppError {
  constructor(message = "Sign in to continue.") {
    super(message, "SIGN_IN_REQUIRED", 401);
    this.name = "SignInRequiredError";
  }
}
