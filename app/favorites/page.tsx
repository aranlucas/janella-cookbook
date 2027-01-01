import { redirect } from "next/navigation";
import { loadRecipeList, recipePageSchema, RECIPES_PER_PAGE } from "@/lib/recipe-browse";
import { PaginationControls } from "@/components/recipe/pagination-controls";
import { RecipeListError } from "@/components/recipe/recipe-list-error";
import { Suspense } from "react";
import { Heart } from "lucide-react";
import { listRecipes } from "@/lib/recipe-queries";
import { RecipeGrid } from "@/components/recipe/recipe-grid";
import { AppLayout } from "@/components/layout/app-layout";

import { EmptyState, RecipeGridSkeleton } from "@/components/layout/page-state";
import { getViewer } from "@/lib/session";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Your Favorites | Janella's Kitchen",
  description: "The recipes you have favorited, kept with your account.",
  path: "/favorites",
});

// Favorites belong to the signed-in member, so this page is never cached.
export const dynamic = "force-dynamic";

function getFavoriteRecipes(userId: string, page: number) {
  return listRecipes(
    {
      favoritedBy: userId,
      limit: RECIPES_PER_PAGE,
      offset: (page - 1) * RECIPES_PER_PAGE,
      orderBy: [{ title: "asc" }, { id: "asc" }],
    },
    "card",
  );
}

interface FavoritesListProps {
  readonly page: number;
}

async function FavoritesList({ page }: FavoritesListProps) {
  const viewer = await getViewer();

  if (!viewer) {
    return (
      <EmptyState
        icon={Heart}
        title="Your favorites live with your account"
        description="Sign in to keep a list of the recipes you love. It is yours alone; other cooks keep their own."
        actionHref="/sign-in?next=%2Ffavorites"
        actionLabel="Sign in"
      />
    );
  }

  const result = await loadRecipeList(getFavoriteRecipes(viewer.id, page));

  if (!result) {
    return <RecipeListError />;
  }

  const { recipes, total } = result;
  const totalPages = Math.ceil(total / RECIPES_PER_PAGE);

  // A stale or typed page number past the end goes to the last page that has favorites.
  if (recipes.length === 0 && total > 0) {
    redirect(totalPages > 1 ? `/favorites?page=${totalPages}` : "/favorites");
  }

  if (recipes.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="No favorites yet"
        description="Open a recipe and press Favorite to keep it here."
        actionHref="/"
        actionLabel="Browse Recipes"
      />
    );
  }

  return (
    <>
      <RecipeGrid recipes={recipes} />
      <PaginationControls currentPage={page} totalPages={totalPages} baseUrl="/favorites" />
    </>
  );
}

interface FavoritesPageProps {
  readonly searchParams: Promise<{ readonly page?: string | string[] }>;
}

export default async function FavoritesPage({ searchParams }: FavoritesPageProps) {
  const page = recipePageSchema.parse((await searchParams).page);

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
        <FavoritesList page={page} />
      </Suspense>
    </AppLayout>
  );
}
