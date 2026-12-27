import { RecipeListError } from "@/components/recipe/recipe-list-error";
import { unstable_cache } from "next/cache";
import { Suspense } from "react";
import { Search } from "lucide-react";
import Link from "next/link";
import {
  browseRecipes,
  firstParam,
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

function homeHref(q: string | undefined, category: string | undefined, sort: SortOption): string {
  const params = new URLSearchParams();

  if (q) {
    params.set("q", q);
  }

  if (category) {
    params.set("category", category);
  }

  if (sort !== "recent") {
    params.set("sort", sort);
  }

  const queryString = params.toString();

  return queryString ? `/?${queryString}` : "/";
}

interface RecipesPageProps {
  readonly searchParams: Promise<{
    readonly q?: string | string[];
    readonly category?: string | string[];
    readonly page?: string | string[];
    readonly sort?: string | string[];
  }>;
}

type RecipeListProps = {
  readonly query?: string;
  readonly category?: string;
  readonly page: number;
  readonly sort: SortOption;
};

export async function generateMetadata({ searchParams }: RecipesPageProps): Promise<Metadata> {
  const params = await searchParams;
  const q = firstParam(params.q);
  const category = firstParam(params.category);
  const sort = firstParam(params.sort);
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

  return createPageMetadata({
    title,
    description,
    path: homeHref(q, category, normalizedSort),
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
  const baseUrl = homeHref(query, category, sort);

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
  const q = firstParam(searchParams.q);
  const category = firstParam(searchParams.category);
  const sort = firstParam(searchParams.sort);
  const currentPage = recipePageSchema.parse(searchParams.page);
  const currentSort: SortOption = isSortOption(sort) ? sort : "recent";

  const title = category
    ? `${category.charAt(0).toUpperCase() + category.slice(1)} Recipes`
    : q
      ? `Search: "${q}"`
      : "All Recipes";

  const description = category
    ? `Browsing all ${category.toLowerCase()} recipes.`
    : "Explore the complete collection of tried and true favorites.";

  const buildSortHref = (sortValue: SortOption) => homeHref(q, category, sortValue);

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
      <Suspense fallback={<RecipeGridSkeleton />}>
        <RecipeList query={q} category={category} page={currentPage} sort={currentSort} />
      </Suspense>
    </AppLayout>
  );
}
