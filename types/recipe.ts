import type {
  Recipe as PrismaRecipe,
  Ingredient as PrismaIngredient,
  Instruction as PrismaInstruction,
  Tag as PrismaTag,
  RecipeImage as PrismaRecipeImage,
  Difficulty,
  Course,
  SourceType,
} from "@prisma/client";

import type { z } from "zod";
import type { ingredientSchema, instructionSchema } from "@/lib/validations";

export type { Difficulty, Course, SourceType };

export type Recipe = Readonly<PrismaRecipe>;

export type Ingredient = Readonly<PrismaIngredient>;

export type Instruction = Readonly<PrismaInstruction>;

export type Tag = Readonly<PrismaTag>;

export type RecipeImage = Readonly<PrismaRecipeImage>;

/** The public byline of the member who shared a recipe. */
export interface RecipeContributor {
  readonly id: string;
  readonly name: string;
}

// Favorites are per member (the Favorite model), not a property of the recipe.
export interface RecipeWithRelations extends Omit<Recipe, "embedding" | "saveKey"> {
  readonly ingredients: readonly Ingredient[];
  readonly instructions: readonly Instruction[];
  readonly tags: readonly Tag[];
  readonly images: readonly RecipeImage[];
  /** Null for recipes saved before accounts existed or added through MCP. */
  readonly createdBy: RecipeContributor | null;
}

export type IngredientInput = Readonly<z.infer<typeof ingredientSchema>>;

export type InstructionInput = Readonly<z.infer<typeof instructionSchema>>;

export interface RecipeInput extends ParsedRecipe {
  readonly tags?: readonly string[];
  readonly sourceUrl?: string;
  readonly sourceType: SourceType;
  readonly notes?: string;
  readonly rating?: number;
}

export interface SearchFilters {
  readonly cuisine?: readonly string[];
  readonly course?: readonly Course[];
  readonly difficulty?: readonly Difficulty[];
  readonly maxTime?: number;
  readonly tags?: readonly string[];
  /** Member ID: only recipes this member has favorited. */
  readonly favoritedBy?: string;
}

export interface SearchResult {
  readonly recipe: RecipeWithRelations;
  readonly score: number;
  readonly highlights?: readonly string[];
}

export interface ParsedRecipe {
  readonly title: string;
  readonly description?: string;
  readonly ingredients: readonly IngredientInput[];
  readonly instructions: readonly InstructionInput[];
  readonly prepTime?: number;
  readonly cookTime?: number;
  readonly totalTime?: number;
  readonly servings?: string;
  readonly difficulty?: Difficulty;
  readonly cuisine?: string;
  readonly course?: Course;
  readonly imageUrl?: string;
}
