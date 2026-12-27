import { RecipeListError } from "@/components/recipe/recipe-list-error";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { AppLayout } from "@/components/layout/app-layout";
import { EmptyState } from "@/components/layout/page-state";
import { MemberAvatar } from "@/components/member/member-avatar";
import { PaginationControls } from "@/components/recipe/pagination-controls";
import { RecipeGrid } from "@/components/recipe/recipe-grid";
import { createPageMetadata } from "@/lib/metadata";
import { prisma, withDatabaseRetry } from "@/lib/prisma";
import { loadRecipeList, recipePageSchema, RECIPES_PER_PAGE } from "@/lib/recipe-browse";
import { listRecipes } from "@/lib/recipe-queries";
import { getViewer } from "@/lib/session";

// New recipes must appear on their cook's page as soon as they are shared.
export const dynamic = "force-dynamic";

interface PageProps {
  readonly params: Promise<{ readonly id: string }>;
  readonly searchParams: Promise<{ readonly page?: string | string[] }>;
}

const joined = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

// Only the public profile: a member's email never leaves the server.
// A failed read throws to the route boundary. Only a missing member is a 404.
function getCook(id: string) {
  return withDatabaseRetry(() =>
    prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, createdAt: true },
    }),
  );
}

function getCookRecipes(cookId: string, page: number) {
  return listRecipes(
    {
      createdById: cookId,
      limit: RECIPES_PER_PAGE,
      offset: (page - 1) * RECIPES_PER_PAGE,
    },
    "card",
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const cook = await getCook(id);

  return createPageMetadata({
    title: cook ? `Recipes from ${cook.name} | Janella's Kitchen` : "Cook Not Found | Cookbook",
    description: cook ? `Every recipe ${cook.name} has shared with the library.` : undefined,
    path: `/cooks/${id}`,
    noIndex: !cook,
  });
}

export default async function CookPage({ params, searchParams }: PageProps) {
  const [{ id }, { page }] = await Promise.all([params, searchParams]);
  const currentPage = recipePageSchema.parse(page);
  const cook = await getCook(id);

  if (!cook) {
    notFound();
  }

  const [viewer, result] = await Promise.all([
    getViewer(),
    loadRecipeList(getCookRecipes(cook.id, currentPage)),
  ]);

  if (!result) {
    return (
      <AppLayout customContent>
        <RecipeListError />
      </AppLayout>
    );
  }

  const { recipes, total } = result;

  // A stale or typed page number past the end goes to the last page that has recipes.
  if (recipes.length === 0 && total > 0) {
    const lastPage = Math.ceil(total / RECIPES_PER_PAGE);

    redirect(lastPage > 1 ? `/cooks/${cook.id}?page=${lastPage}` : `/cooks/${cook.id}`);
  }

  const isSelf = viewer?.id === cook.id;

  return (
    <AppLayout customContent>
      <section className="border-be border-border/70 pbs-6 pbe-7 sm:pbs-8 sm:pbe-9">
        <div className="container flex items-center gap-4 sm:gap-6">
          <MemberAvatar name={cook.name} className="size-16 text-3xl sm:size-24 sm:text-5xl" />
          <div className="min-w-0">
            <h1 className="font-display text-4xl leading-display font-semibold text-balance text-foreground sm:text-6xl">
              {isSelf ? "Your recipes" : cook.name}
            </h1>
            <p className="mbs-2 text-base text-muted-foreground sm:text-lg">
              {total} {total === 1 ? "recipe" : "recipes"} shared, cooking here since{" "}
              <time dateTime={cook.createdAt.toISOString()}>{joined.format(cook.createdAt)}</time>
            </p>
          </div>
        </div>
      </section>

      <section className="container py-6 sm:py-8">
        {recipes.length > 0 ? (
          <>
            <RecipeGrid recipes={recipes} hideByline />
            <PaginationControls
              currentPage={currentPage}
              totalPages={Math.ceil(total / RECIPES_PER_PAGE)}
              baseUrl={`/cooks/${cook.id}`}
            />
          </>
        ) : isSelf ? (
          <EmptyState
            icon={BookOpen}
            title="You have not shared a recipe yet"
            description="Bring one in from a link, a photo, or your own notes. It appears here and in the library under your name."
            actionHref="/recipes/new"
            actionLabel="Share a recipe"
          />
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No recipes shared yet"
            description={`${cook.name} has not shared a recipe yet.`}
            actionHref="/"
            actionLabel="Browse the library"
          />
        )}
      </section>
    </AppLayout>
  );
}
