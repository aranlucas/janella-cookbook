import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { EmptyState } from "@/components/layout/page-state";
import { canManageRecipe } from "@/lib/permissions";
import { getViewer } from "@/lib/session";
import { getRecipeBySlug } from "@/lib/recipe-queries";
import { ManualRecipeForm } from "@/components/forms/manual-recipe-form";
import { AppLayout } from "@/components/layout/app-layout";
import { createPageMetadata } from "@/lib/metadata";
import type { RecipeWithRelations } from "@/types/recipe";
import type { Metadata } from "next";

// Recipe edits must be visible immediately after saving.
export const dynamic = "force-dynamic";

interface PageProps {
  readonly params: Promise<{ readonly slug: string }>;
}

async function getRecipe(slug: string): Promise<RecipeWithRelations | null> {
  try {
    return await getRecipeBySlug(slug);
  } catch (error) {
    console.error("Error fetching recipe:", error);

    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const recipe = await getRecipe(slug);

  if (!recipe) {
    return createPageMetadata({
      title: "Recipe Not Found | Cookbook",
      description: "This recipe could not be found.",
      path: `/recipe/${slug}/edit`,
      noIndex: true,
    });
  }

  return createPageMetadata({
    title: `Edit ${recipe.title} | Cookbook`,
    description: `Update ingredients, instructions, and details for ${recipe.title}.`,
    path: `/recipe/${recipe.slug}/edit`,
    image: recipe.imageUrl ?? undefined,
    noIndex: true,
  });
}

export default async function EditRecipePage({ params }: PageProps) {
  const { slug } = await params;
  const recipe = await getRecipe(slug);

  if (!recipe) {
    notFound();
  }

  const viewer = await getViewer();

  if (!viewer) {
    redirect(`/sign-in?next=${encodeURIComponent(`/recipe/${recipe.slug}/edit`)}`);
  }

  if (!canManageRecipe(viewer, recipe)) {
    return (
      <AppLayout
        contentMaxWidth="4xl"
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Recipes", href: "/recipes" },
          { label: recipe.title, href: `/recipe/${recipe.slug}` },
          { label: "Edit", active: true },
        ]}
      >
        <EmptyState
          icon={Lock}
          title="This recipe is not yours to edit"
          description={
            recipe.createdBy
              ? `${recipe.createdBy.name} shared this recipe, so only they can change it. You can still cook it, favorite it, or share your own version.`
              : "This recipe is part of the kitchen's original collection. You can still cook it, favorite it, or share your own version."
          }
          actionHref={`/recipe/${recipe.slug}`}
          actionLabel="Back to the recipe"
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      contentType="form"
      contentMaxWidth="4xl"
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Recipes", href: "/recipes" },
        { label: recipe.title, href: `/recipe/${recipe.slug}` },
        { label: "Edit", active: true },
      ]}
      title="Edit Recipe"
      description="Update details, ingredients, and steps. Changes are saved when you press Update Recipe."
      contentClassName="py-5 sm:py-7"
    >
      <ManualRecipeForm initialData={recipe} />
    </AppLayout>
  );
}
