import { redirect } from "next/navigation";
import { RecipeIntake } from "@/components/forms/recipe-intake";
import { getViewer } from "@/lib/session";
import { AppLayout } from "@/components/layout/app-layout";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";

type AddRecipePageProps = { readonly searchParams: Promise<{ source?: string }> };

export const metadata: Metadata = createPageMetadata({
  title: "Share a Recipe | Janella's Kitchen",
  description: "Share a recipe with the library from a link, a photo, text or your own notes.",
  path: "/recipes/new",
});

export default async function AddRecipePage({ searchParams }: AddRecipePageProps) {
  const { source } = await searchParams;

  // Asked for before any work starts, so signing in never costs a draft.
  if (!(await getViewer())) {
    const destination = source
      ? `/recipes/new?source=${encodeURIComponent(source)}`
      : "/recipes/new";

    redirect(`/sign-in?next=${encodeURIComponent(destination)}`);
  }

  return (
    <AppLayout
      contentType="form"
      contentMaxWidth="5xl"
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Recipes", href: "/recipes" },
        { label: "New Recipe", active: true },
      ]}
      title="Share a Recipe"
      description="Bring it in, check the details, and add it to the library under your name."
    >
      <RecipeIntake initialLink={source} />
    </AppLayout>
  );
}
