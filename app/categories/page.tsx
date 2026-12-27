import Link from "next/link";
import { FolderOpen } from "lucide-react";
import { unstable_cache } from "next/cache";
import { loadCategories } from "@/lib/categories";
import { loadRecipeList } from "@/lib/recipe-browse";
import { RecipeListError } from "@/components/recipe/recipe-list-error";
import { AppLayout } from "@/components/layout/app-layout";
import { EmptyState } from "@/components/layout/page-state";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

export const metadata: Metadata = createPageMetadata({
  title: "Categories | Cookbook",
  description: "Browse recipe collections by course and cuisine.",
  path: "/categories",
});

// This page renders on every request. Caching the list keeps those renders off the database.
// A failed read throws, and errors are never stored. revalidatePath("/categories") refreshes it.
const getCategories = unstable_cache(loadCategories, ["categories"], { revalidate: 86400 });

export default async function CategoriesPage() {
  const categories = await loadRecipeList(getCategories());

  return (
    <AppLayout
      contentType="cards"
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Categories", active: true },
      ]}
      title="Categories"
      description={
        categories
          ? `Browse ${categories.length} collections of recipes.`
          : "Browse collections of recipes."
      }
    >
      {categories === null ? (
        <RecipeListError />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No categories yet"
          description="Add a few recipes and we will build your category map automatically."
          actionHref="/recipes/new"
          actionLabel="Add Recipe"
        />
      ) : (
        <div className="flex flex-col gap-10">
          {(["course", "cuisine"] as const).map((type) => {
            const group = categories.filter((category) => category.type === type);

            if (group.length === 0) {
              return null;
            }

            return (
              <section key={type}>
                <h2 className="mbe-3 font-display text-2xl font-semibold sm:text-3xl">
                  {type === "course" ? "Courses" : "Cuisines"}
                </h2>
                <ul className="grid border-bs border-border/70 sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
                  {group.map((category) => (
                    <li key={category.value} className="border-be border-border/70">
                      <Link
                        href={`/?category=${encodeURIComponent(category.value.toLowerCase())}`}
                        className="group flex items-baseline justify-between gap-4 py-3"
                      >
                        <span
                          className="truncate font-display text-xl font-semibold transition-colors group-hover:text-primary sm:text-2xl"
                          title={category.name}
                        >
                          {category.name}
                        </span>
                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                          {category.count} {category.count === 1 ? "recipe" : "recipes"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </AppLayout>
  );
}
