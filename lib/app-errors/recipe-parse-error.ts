import { AppError } from "./app-error";

export class RecipeParseError extends AppError {
  constructor(message: string) {
    super(message, "RECIPE_PARSE_ERROR", 400);
    this.name = "RecipeParseError";
  }
}
