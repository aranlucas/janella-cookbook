import { Suspense } from "react";
import { Heart } from "lucide-react";
import { listRecipes } from "@/lib/recipe-queries";
import { RecipeGrid } from "@/components/recipe/recipe-grid";
import { AppLayout } from "@/components/layout/app-layout";
import { ButtonLink } from "@/components/recipe/button-link";
import { EmptyState, RecipeGridSkeleton } from "@/components/layout/page-state";
import { getViewer } from "@/lib/session";
import type { RecipeWithRelations } from "@/types/recipe";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Your Favorites | Janella's Kitchen",
  description: "The recipes you have favorited, kept with your account.",
  path: "/favorites",
});

// Favorites belong to the signed-in member, so this page is never cached.
export const dynamic = "force-dynamic";

async function getFavoriteRecipes(userId: string): Promise<readonly RecipeWithRelations[]> {
  try {
    const { recipes } = await listRecipes({
      favoritedBy: userId,
      limit: 100,
      orderBy: { title: "asc" },
    });

    return recipes;
  } catch (error) {
    console.error("Error fetching favorite recipes:", error);

    return [];
  }
}

async function FavoritesList() {
  const viewer = await getViewer();

  if (!viewer) {
    return (
      <EmptyState
        icon={Heart}
        title="Your favorites live with your account"
        description="Sign in to keep a list of the recipes you love. It is yours alone; other cooks keep their own."
        actionHref="/sign-in?next=%2Ffavorites"
        actionLabel="Sign in"
        action={
          <ButtonLink
            href="/sign-up?next=%2Ffavorites"
            variant="outline"
            size="lg"
            className="px-5"
          >
            Create an account
          </ButtonLink>
        }
      />
    );
  }

  const recipes = await getFavoriteRecipes(viewer.id);

  if (recipes.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="No favorites yet"
        description="Open a recipe and press Favorite to keep it here."
        actionHref="/recipes"
        actionLabel="Browse Recipes"
      />
    );
  }

  return <RecipeGrid recipes={recipes} />;
}

export default function FavoritesPage() {
  return (
    <AppLayout
      contentType="cards"
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Your Favorites", active: true },
      ]}
      title="Your Favorites"
      description="The recipes you keep coming back to."
    >
      <Suspense fallback={<RecipeGridSkeleton count={4} />}>
        <FavoritesList />
      </Suspense>
    </AppLayout>
  );
}
