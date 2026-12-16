import type { UIMessage } from "ai";
import { z } from "zod";

export const recipeIdSchema = z.string().trim().min(1, "Recipe ID is required");

export const favoriteRecipeSchema = z.object({
  id: recipeIdSchema,
  isFavorite: z.boolean({ error: "Favorite must be true or false" }),
});

export const ingredientSchema = z.object({
  quantity: z.string().optional(),
  unit: z.string().optional(),
  name: z.string().trim().min(1, "Ingredient name is required"),
  notes: z.string().optional(),
  group: z.string().optional(),
  sortOrder: z.number().optional(),
});

export const instructionSchema = z.object({
  text: z.string().trim().min(1, "Instruction text is required"),
  group: z.string().optional(),
  sortOrder: z.number().optional(),
  duration: z.number().optional(),
  imageUrl: z.string().url().optional().or(z.literal("")),
});

export const difficultyValues = ["EASY", "MEDIUM", "HARD", "EXPERT"] as const;

export type DifficultyValue = (typeof difficultyValues)[number];

export const courseValues = [
  "BREAKFAST",
  "LUNCH",
  "DINNER",
  "APPETIZER",
  "SIDE",
  "DESSERT",
  "SNACK",
  "DRINK",
  "SAUCE",
  "BREAD",
] as const;

export type CourseValue = (typeof courseValues)[number];

export const sourceTypeValues = [
  "URL_IMPORT",
  "MANUAL",
  "NATURAL_LANGUAGE",
  "PHOTO",
  "API",
] as const;

export type SourceTypeValue = (typeof sourceTypeValues)[number];

export const recipeInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Recipe title is required")
    .max(200, "Title must be less than 200 characters"),
  description: z.string().max(2000, "Description too long").optional(),
  prepTime: z.number().int().min(0).max(10000).optional().nullable(),
  cookTime: z.number().int().min(0).max(10000).optional().nullable(),
  totalTime: z.number().int().min(0).max(10000).optional().nullable(),
  servings: z.string().max(50).optional(),
  difficulty: z.enum(difficultyValues).optional(),
  cuisine: z.string().max(100).optional(),
  course: z.enum(courseValues).optional(),
  imageUrl: z.string().url("Invalid image URL").optional().or(z.literal("")),
  notes: z.string().max(5000, "Notes too long").optional(),
  rating: z.number().min(1).max(5).optional().nullable(),
  tags: z.array(z.string().max(50)).optional(),
  sourceUrl: z.string().url("Invalid source URL").optional().or(z.literal("")),
  sourceType: z.enum(sourceTypeValues),
  ingredients: z.array(ingredientSchema).min(1, "At least one ingredient is required"),
  instructions: z.array(instructionSchema).min(1, "At least one instruction is required"),
});

type ParsedRecipeInputSchema = z.infer<typeof recipeInputSchema>;

export type RecipeInputSchema = ParsedRecipeInputSchema;

/** MCP tools use the same recipe validation as the app. Array order defines step order. */
export const mcpAddRecipeSchema = recipeInputSchema.omit({ sourceType: true }).extend({
  ingredients: z
    .array(ingredientSchema.omit({ sortOrder: true }))
    .min(1)
    .max(1000),
  instructions: z
    .array(
      instructionSchema.omit({ sortOrder: true }).extend({
        duration: z.number().int().min(0).max(10000).optional(),
      }),
    )
    .min(1)
    .max(1000),
  rating: z.number().int().min(1).max(5).optional().nullable(),
  saveKey: z
    .string()
    .uuid()
    .optional()
    .describe("Optional UUID. Reuse the same key when retrying a save to avoid duplicate recipes."),
});

export const recipeListSchema = z.object({
  query: z.string().trim().min(1).max(500).optional().describe("Keyword search in recipe content"),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).max(1000000).default(0),
  cuisine: z.string().trim().min(1).max(100).optional(),
  course: z.enum(courseValues).optional(),
  difficulty: z.enum(difficultyValues).optional(),
  tag: z.string().trim().min(1).max(100).optional().describe("Tag slug"),
  maxTime: z.number().int().min(0).max(10000).optional().describe("Maximum total time in minutes"),
});

export type RecipeListInput = Readonly<z.infer<typeof recipeListSchema>>;

export const mcpListRecipesSchema = recipeListSchema;

/**
 * `/recipes?category=` links carry a lowercased course enum or cuisine value.
 * Resolve them to structured filters so browsing matches category counts.
 */
export const recipeCategorySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .transform((value) => {
    const course = courseValues.find((candidate) => candidate === value.toUpperCase());

    return course ? { course } : { cuisine: value };
  });

export type RecipeCategoryFilter = z.infer<typeof recipeCategorySchema>;

export const mcpGetRecipeSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe("Recipe slug returned by list_recipes or add_recipe"),
});

export const urlImportSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Please enter a valid URL")
    .refine((value) => /^https?:\/\//i.test(value), "Use an HTTP or HTTPS URL"),
});

export type UrlImportSchema = z.infer<typeof urlImportSchema>;

export const textImportSchema = z.object({
  text: z.string().min(20, "Please enter more recipe text").max(50000, "Text is too long"),
});

export type TextImportSchema = z.infer<typeof textImportSchema>;

export const youtubeImportSchema = z.object({
  url: z
    .string()
    .url("Please enter a valid URL")
    .refine(
      (url) => {
        try {
          const parsedUrl = new URL(url);

          return (
            parsedUrl.hostname === "www.youtube.com" ||
            parsedUrl.hostname === "youtube.com" ||
            parsedUrl.hostname === "youtu.be" ||
            parsedUrl.hostname === "m.youtube.com"
          );
        } catch {
          return false;
        }
      },
      { message: "Please enter a valid YouTube URL" },
    ),
});

export type YouTubeImportSchema = z.infer<typeof youtubeImportSchema>;

/**
 * Limits for the AI routes. Anyone can search, and anyone can create an account to chat or
 * estimate nutrition, so each request is capped well above real use.
 */
export const AI_REQUEST_LIMITS = {
  /** About 100 questions and answers. */
  chatMessages: 200,
  /**
   * Text, reasoning and tool data across one conversation, measured as JSON: about one large
   * model context. Attached images don't count; Vercel's 4.5 MB request limit bounds them.
   */
  chatChars: 400_000,
  /** The most ingredients the recipe MCP tool accepts. */
  nutritionIngredients: 1000,
  /** All ingredient fields together. A long real recipe uses a few thousand. */
  nutritionIngredientChars: 20_000,
  /** Values in one search filter, such as cuisines or tags. */
  searchFilterValues: 50,
} as const;

const filterValues = <T extends z.ZodType>(value: T) =>
  z.array(value).max(AI_REQUEST_LIMITS.searchFilterValues, "Choose fewer filters").optional();

export const searchFiltersSchema = z.object({
  cuisine: filterValues(z.string().max(100)),
  course: filterValues(z.enum(courseValues)),
  difficulty: filterValues(z.enum(difficultyValues)),
  maxTime: z.number().min(0).optional(),
  tags: filterValues(z.string().max(100)),
  isFavorite: z.boolean().optional(),
});

export type SearchFiltersSchema = z.infer<typeof searchFiltersSchema>;

export const searchRequestSchema = z.object({
  query: z.string().min(1, "Search query is required").max(500),
  filters: searchFiltersSchema.optional(),
  limit: z.number().min(1).max(100).optional(),
  offset: z.number().min(0).optional(),
});

export type SearchRequestSchema = z.infer<typeof searchRequestSchema>;

const CONVERSATION_TOO_LONG = "This conversation is too long. Reload the page to start a new chat.";

const conversationMessageSchema = z.looseObject({
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.looseObject({ type: z.string() })),
});

/**
 * The parts the model reads, measured as JSON. An attached image counts only by its media type:
 * its data URL is bounded by Vercel's request limit instead.
 */
function conversationChars(messages: readonly UIMessage[]): number {
  return JSON.stringify(
    messages.map(({ parts }) =>
      parts.map((part) => (part.type === "file" ? part.mediaType : part)),
    ),
  ).length;
}

// The AI SDK validates each part against the agent's tools after this; these checks are cheap
// enough to run before connecting to the grocery MCP server.
export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.custom<UIMessage>((value) => conversationMessageSchema.safeParse(value).success, {
        error: "Send the conversation as user and assistant chat messages",
      }),
    )
    .min(1, "Send a message")
    .max(AI_REQUEST_LIMITS.chatMessages, CONVERSATION_TOO_LONG)
    .refine(
      (messages) => conversationChars(messages) <= AI_REQUEST_LIMITS.chatChars,
      CONVERSATION_TOO_LONG,
    ),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      accuracy: z.number().optional(),
    })
    .optional(),
});

const TOO_MANY_INGREDIENTS = "This recipe has too many ingredients to estimate at once";

const nutritionIngredientSchema = z.object({
  quantity: z.string().optional().nullable(),
  unit: z.string().optional().nullable(),
  name: z.string(),
  notes: z.string().optional().nullable(),
});

type NutritionIngredient = z.infer<typeof nutritionIngredientSchema>;

function ingredientChars(ingredients: readonly NutritionIngredient[]): number {
  return ingredients.reduce(
    (total, { quantity, unit, name, notes }) =>
      total + (quantity?.length ?? 0) + (unit?.length ?? 0) + name.length + (notes?.length ?? 0),
    0,
  );
}

// Title and servings use the limits a saved recipe already meets.
export const nutritionRequestSchema = z.object({
  title: z.string().max(200, "Title must be less than 200 characters"),
  ingredients: z
    .array(nutritionIngredientSchema)
    .max(AI_REQUEST_LIMITS.nutritionIngredients, TOO_MANY_INGREDIENTS)
    .refine(
      (ingredients) => ingredientChars(ingredients) <= AI_REQUEST_LIMITS.nutritionIngredientChars,
      TOO_MANY_INGREDIENTS,
    ),
  servings: z.string().max(50).optional().nullable(),
});

// Drafts may be incomplete; saving still requires recipeInputSchema.
export const recipeDraftSchema = recipeInputSchema.extend({
  title: z.string().max(200),
  ingredients: z.array(ingredientSchema.extend({ name: z.string() })),
  instructions: z.array(instructionSchema.extend({ text: z.string() })),
});

export const signInSchema = z.object({
  email: z.string().trim().min(1, "Enter your email").email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export type SignInSchema = z.infer<typeof signInSchema>;

const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use 128 characters or fewer");

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter the name to show on your recipes")
  .max(60, "Use 60 characters or fewer");

export const signUpSchema = z.object({
  name: displayNameSchema,
  email: z.string().trim().min(1, "Enter your email").email("Enter a valid email address"),
  password: passwordSchema,
});

export type SignUpSchema = z.infer<typeof signUpSchema>;

export const profileSchema = z.object({ name: displayNameSchema });

export type ProfileSchema = z.infer<typeof profileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: passwordSchema,
});

export type ChangePasswordSchema = z.infer<typeof changePasswordSchema>;

/**
 * Where to send a member after signing in. Only same-site paths are followed, so a crafted
 * sign-in link cannot forward someone to another site.
 */
// Control characters are refused too: browsers strip tabs and newlines, so "/\t/host" reads as "//host".
const returnPathSchema = z
  .string()
  .regex(/^\/(?!\/)[^\\\p{Cc}]*$/u)
  .catch("/");

export function safeReturnPath(value: string | readonly string[] | undefined): string {
  return returnPathSchema.parse(value);
}
