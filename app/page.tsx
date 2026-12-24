import { RecipeListError } from "@/components/recipe/recipe-list-error";
import { unstable_cache } from "next/cache";
import { Suspense } from "react";
import { Search } from "lucide-react";
import Link from "next/link";
import {
  browseRecipes,
  loadRecipeList,
  isSortOption,
  recipePageSchema,
  RECIPES_PER_PAGE,
  SORT_OPTIONS,
  type SortOption,
} from "@/lib/recipe-browse";
import { SearchBar } from "@/components/search/search-bar";
import { RecipeGrid } from "@/components/recipe/recipe-grid";
import { ButtonLink } from "@/components/recipe/button-link";
import { PaginationControls } from "@/components/recipe/pagination-controls";
import { EmptyState, RecipeGridSkeleton } from "@/components/layout/page-state";
import { AppLayout } from "@/components/layout/app-layout";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";
import { cn } from "@/lib/utils";

// This page reads its address, so it renders on every request. Caching the default list keeps those
// renders off the database. It is the same for everyone, and revalidatePath("/") refreshes it.
// A failed read throws, and errors are never stored.
// The list outlives a deployment, so change the key when the fields on a card change.
const loadDefaultRecipes = unstable_cache(
  () => browseRecipes({ page: 1, sort: "recent" }),
  ["default-recipes"],
  { revalidate: 86400 },
);

interface RecipesPageProps {
  readonly searchParams: Promise<{
    readonly q?: string;
    readonly category?: string;
    readonly page?: string | string[];
    readonly sort?: string;
  }>;
}

type RecipeListProps = {
  readonly query?: string;
  readonly category?: string;
  readonly page: number;
  readonly sort: SortOption;
};

export async function generateMetadata({ searchParams }: RecipesPageProps): Promise<Metadata> {
  const { q, category, sort } = await searchParams;
  const normalizedSort: SortOption = isSortOption(sort) ? sort : "recent";

  const title = category
    ? `${category.charAt(0).toUpperCase() + category.slice(1)} Recipes | Cookbook`
    : q
      ? `Search: "${q}" | Cookbook`
      : "All Recipes | Cookbook";

  const description = category
    ? `Browsing all ${category.toLowerCase()} recipes.`
    : q
      ? `Search results for "${q}" in the library.`
      : "Explore the complete collection of tried and true favorites.";

  const query = new URLSearchParams();

  if (q) {
    query.set("q", q);
  }

  if (category) {
    query.set("category", category);
  }

  if (normalizedSort !== "recent") {
    query.set("sort", normalizedSort);
  }

  const queryString = query.toString();

  return createPageMetadata({
    title,
    description,
    path: queryString ? `/?${queryString}` : "/",
  });
}

async function RecipeList({ query, category, page, sort }: RecipeListProps) {
  const isDefault = !query && !category && page === 1 && sort === "recent";

  const result = await loadRecipeList(
    isDefault ? loadDefaultRecipes() : browseRecipes({ query, category, page, sort }),
  );

  if (!result) {
    return <RecipeListError />;
  }

  const { recipes, total } = result;

  if (recipes.length === 0) {
    return (
      <EmptyState
        icon={Search}
        title="No recipes found"
        description={
          query
            ? `We couldn't find anything matching "${query}".`
            : "Try adjusting your filters or search terms."
        }
        action={
          <ButtonLink href="/" variant="outline" size="lg" className="px-5">
            View All Recipes
          </ButtonLink>
        }
      />
    );
  }

  const totalPages = Math.ceil(total / RECIPES_PER_PAGE);
  const baseParams = new URLSearchParams();

  if (query) {
    baseParams.set("q", query);
  }

  if (category) {
    baseParams.set("category", category);
  }

  if (sort !== "recent") {
    baseParams.set("sort", sort);
  }

  const baseQuery = baseParams.toString();
  const baseUrl = baseQuery ? `/?${baseQuery}` : "/";

  const firstShown = (page - 1) * RECIPES_PER_PAGE + 1;
  const lastShown = firstShown + recipes.length - 1;

  return (
    <div>
      <p className="mbe-4 text-sm text-muted-foreground">
        {total <= RECIPES_PER_PAGE
          ? `${total} ${total === 1 ? "recipe" : "recipes"}`
          : `Showing ${firstShown}–${lastShown} of ${total} recipes`}
      </p>
      <RecipeGrid recipes={recipes} />
      <PaginationControls currentPage={page} totalPages={totalPages} baseUrl={baseUrl} />
    </div>
  );
}

export default async function RecipesPage(props: RecipesPageProps) {
  const searchParams = await props.searchParams;
  const { q, category, page, sort } = searchParams;
  const currentPage = recipePageSchema.parse(page);
  const currentSort: SortOption = isSortOption(sort) ? sort : "recent";

  const title = category
    ? `${category.charAt(0).toUpperCase() + category.slice(1)} Recipes`
    : q
      ? `Search: "${q}"`
      : "All Recipes";

  const description = category
    ? `Browsing all ${category.toLowerCase()} recipes.`
    : "Explore the complete collection of tried and true favorites.";

  const sharedParams = new URLSearchParams();

  if (q) {
    sharedParams.set("q", q);
  }

  if (category) {
    sharedParams.set("category", category);
  }

  const buildSortHref = (sortValue: SortOption) => {
    const params = new URLSearchParams(sharedParams);

    if (sortValue !== "recent") {
      params.set("sort", sortValue);
    }

    return params.toString() ? `/?${params.toString()}` : "/";
  };

  return (
    <AppLayout
      contentType="table"
      title={title}
      description={description}
      headerChildren={
        <div className="mbs-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <Suspense>
            <SearchBar
              placeholder="Search within collection..."
              redirectTo="/"
              className="w-full max-w-xl"
            />
          </Suspense>
          <nav aria-label="Sort recipes" className="-mx-1 flex items-center gap-1 overflow-x-auto">
            <span className="shrink-0 px-1 text-sm text-muted-foreground">Sort</span>
            {SORT_OPTIONS.map((option) => {
              const isActive = option.value === currentSort;

              return (
                <Link
                  key={option.value}
                  href={buildSortHref(option.value)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {option.label}
                </Link>
              );
            })}
          </nav>
        </div>
      }
    >
      <Suspense fallback={<RecipeGridSkeleton className="2xl:grid-cols-4" />}>
        <RecipeList query={q} category={category} page={currentPage} sort={currentSort} />
      </Suspense>
    </AppLayout>
  );
}
