"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { Form } from "@/components/ui/form";
import {
  BasicRecipeFields,
  IngredientFields,
  InstructionFields,
  AdditionalRecipeFields,
} from "./recipe-form-sections";
import { toast } from "sonner";
import { z } from "zod";
import { createRecipe, updateRecipe } from "@/lib/actions";
import { recipeInputSchema, recipeDraftSchema, type RecipeInputSchema } from "@/lib/validations";
import { cn } from "@/lib/utils";
import type { RecipeWithRelations, RecipeInput } from "@/types/recipe";

type RecipeSubmissionInput = Readonly<
  Omit<RecipeInputSchema, "tags" | "ingredients" | "instructions">
> & {
  readonly tags?: readonly string[];
  readonly ingredients: readonly Readonly<RecipeInputSchema["ingredients"][number]>[];
  readonly instructions: readonly Readonly<RecipeInputSchema["instructions"][number]>[];
};

interface ManualRecipeFormProps {
  readonly initialData?: RecipeWithRelations;
  readonly draft?: RecipeInputSchema;
  readonly draftKey?: string;
  readonly onSuccess?: (recipe: RecipeWithRelations) => void;
}

type FormSection = "basic" | "ingredients" | "instructions" | "additional";

function getRecipeDefaults(initialData?: RecipeWithRelations, draft?: RecipeInputSchema) {
  return {
    title: initialData?.title ?? "",
    description: initialData?.description ?? "",
    prepTime: initialData?.prepTime ?? undefined,
    cookTime: initialData?.cookTime ?? undefined,
    servings: initialData?.servings ?? "",
    difficulty: initialData?.difficulty ?? undefined,
    cuisine: initialData?.cuisine ?? "",
    course: initialData?.course ?? undefined,
    imageUrl: initialData?.imageUrl ?? "",
    notes: initialData?.notes ?? "",
    tags: initialData?.tags?.map((t) => t.name) ?? [],
    ingredients: initialData?.ingredients?.length
      ? initialData.ingredients.map((i) => ({
          quantity: i.quantity ?? "",
          unit: i.unit ?? "",
          name: i.name,
          notes: i.notes ?? "",
          group: i.group ?? "",
        }))
      : [{ quantity: "", unit: "", name: "", notes: "", group: "" }],
    instructions: initialData?.instructions?.length
      ? initialData.instructions.map((i) => ({
          text: i.text,
          group: i.group ?? "",
          duration: i.duration ?? undefined,
        }))
      : [{ text: "", group: "" }],
    sourceType: initialData?.sourceType ?? "MANUAL",
    sourceUrl: initialData?.sourceUrl ?? "",
    ...draft,
  };
}

export function ManualRecipeForm({
  initialData,
  draft,
  draftKey = "manual",
  onSuccess,
}: Readonly<ManualRecipeFormProps>) {
  const router = useRouter();
  const isEditing = !!initialData;
  const [isPending, startTransition] = useTransition();

  const [sectionOpen, setSectionOpen] = useState<Record<FormSection, boolean>>({
    basic: true,
    ingredients: true,
    instructions: true,
    additional: false,
  });

  const storageKey = `recipe-draft:${draft ? draftKey : (initialData?.id ?? draftKey)}`;
  const saveKey = useRef("");
  const saved = useRef(false);

  const expectedUpdatedAt = useRef(
    initialData ? new Date(initialData.updatedAt).toISOString() : undefined,
  );

  const [saveError, setSaveError] = useState("");

  const form = useForm<RecipeInputSchema>({
    resolver: zodResolver(recipeInputSchema),
    defaultValues: getRecipeDefaults(initialData, draft),
  });

  const { handleSubmit } = form;
  useEffect(() => {
    saveKey.current = crypto.randomUUID();

    try {
      const raw = localStorage.getItem(storageKey);

      if (raw) {
        const stored = z
          .object({
            values: z.unknown().optional(),
            expectedUpdatedAt: z.string().optional(),
            saveKey: z.string().optional(),
          })
          .safeParse(JSON.parse(raw));

        if (stored.success) {
          const parsed = recipeDraftSchema.safeParse(stored.data.values);

          if (parsed.success) {
            form.reset(parsed.data);
          }

          if (stored.data.expectedUpdatedAt) {
            expectedUpdatedAt.current = stored.data.expectedUpdatedAt;
          }

          if (stored.data.saveKey) {
            saveKey.current = stored.data.saveKey;
          }
        }
      }
    } catch {
      /* The editor also works without local storage. */
    }

    const persistDraft = () => {
      if (saved.current) {
        return;
      }

      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            values: form.getValues(),
            saveKey: saveKey.current,
            expectedUpdatedAt: expectedUpdatedAt.current,
          }),
        );
      } catch {
        /* Keep the in-memory draft. */
      }
    };

    persistDraft();

    const unsubscribe = form.subscribe({
      formState: { values: true },
      callback: () => persistDraft(),
    });

    return unsubscribe;
  }, [form, storageKey]);

  const toggleSection = (section: FormSection) => {
    setSectionOpen((current) => ({
      ...current,
      [section]: !current[section],
    }));
  };

  const onSubmit = (data: RecipeSubmissionInput) => {
    const recipeData: RecipeInput = {
      ...data,
      prepTime: data.prepTime ?? undefined,
      cookTime: data.cookTime ?? undefined,
      totalTime: data.totalTime ?? undefined,
      rating: data.rating ?? undefined,
      tags: data.tags ? [...data.tags] : undefined,
      ingredients: data.ingredients.map((ing, idx) => ({
        ...ing,
        sortOrder: idx,
      })),
      instructions: data.instructions.map((inst, idx) => ({
        ...inst,
        sortOrder: idx,
      })),
    };

    setSaveError("");
    startTransition(async () => {
      try {
        const result = isEditing
          ? await updateRecipe(
              initialData.id,
              {
                ...recipeData,
                prepTime: data.prepTime ?? null,
                cookTime: data.cookTime ?? null,
              },
              expectedUpdatedAt.current,
            )
          : await createRecipe(recipeData, saveKey.current);

        if (!result.success) {
          setSaveError(result.error);
          toast.error(result.error);

          return;
        }

        saved.current = true;

        try {
          localStorage.removeItem(storageKey);
        } catch {
          /* Storage is optional. */
        }

        toast.success(`Recipe ${isEditing ? "updated" : "created"} successfully!`);

        if (onSuccess) {
          onSuccess(result.data);
        } else {
          const slug = result.slug ?? result.data.slug;
          router.push(`/recipe/${slug}`);
          router.refresh();
        }
      } catch {
        setSaveError("The save could not be confirmed. Retry safely; your draft is still here.");
      }
    });
  };

  const submitLabel = isEditing ? "Update Recipe" : "Save recipe";
  const { isDirty, isReady } = form.formState;
  const disabled = !isReady || isPending;

  const handleInvalid = () => {
    setSectionOpen({
      basic: true,
      ingredients: true,
      instructions: true,
      additional: true,
    });
    setSaveError("Check the highlighted fields before saving.");
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>(
        '[aria-invalid="true"], input[name="title"]',
      );

      first?.focus();
      first?.scrollIntoView({ block: "center" });
    });
  };

  return (
    <div>
      <Form {...form}>
        <form
          onSubmit={(event) => void handleSubmit(onSubmit, handleInvalid)(event)}
          className="flex flex-col gap-8"
        >
          {saveError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive"
            >
              {saveError}
            </p>
          )}
          <fieldset disabled={disabled} className="contents">
            <BasicRecipeFields open={sectionOpen.basic} onToggle={() => toggleSection("basic")} />
            <IngredientFields
              open={sectionOpen.ingredients}
              onToggle={() => toggleSection("ingredients")}
            />
            <InstructionFields
              open={sectionOpen.instructions}
              onToggle={() => toggleSection("instructions")}
            />
            <AdditionalRecipeFields
              open={sectionOpen.additional}
              onToggle={() => toggleSection("additional")}
            />
          </fieldset>
          <div className="sticky inset-be-0 z-40 -mx-4 border-bs border-border/70 bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:shadow-lg">
            <div className="flex w-full items-center justify-between gap-3">
              <p className={cn("text-sm", isDirty ? "text-foreground" : "text-muted-foreground")}>
                {isPending
                  ? "Saving changes..."
                  : isDirty
                    ? "Unsaved changes"
                    : isEditing
                      ? "No new changes"
                      : "Ready to save"}
              </p>
              <Button type="submit" size="lg" className="px-5" disabled={disabled}>
                {isPending ? (
                  <>
                    <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
                    {isEditing ? "Updating..." : "Creating..."}
                  </>
                ) : (
                  submitLabel
                )}
              </Button>
            </div>
          </div>
        </form>
      </Form>
    </div>
  );
}
