"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart, ChefHat, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { toggleFavorite } from "@/lib/actions";
import { AddToShoppingListButton } from "@/components/shopping/add-to-shopping-list-button";
import { StartCookingButton } from "@/components/cook-mode/start-cooking-button";
import { useMember } from "@/components/providers/member-context";
import { useMadeThis } from "@/hooks/use-made-this";
import type { RecipeWithRelations } from "@/types/recipe";
import { cn } from "@/lib/utils";

interface RecipeEngagementActionsProps {
  readonly recipe: RecipeWithRelations;
  readonly className?: string;
}

export function RecipeEngagementActions({ recipe, className }: RecipeEngagementActionsProps) {
  const router = useRouter();
  const pathname = usePathname();

  const {
    member,
    isPending,
    areFavoritesPending,
    isFavorite: isFavorited,
    setFavorite,
  } = useMember();

  const isFavorite = isFavorited(recipe.id);
  const { markCooked, isSaving: isCooking } = useMadeThis(recipe.id);
  const { cookCount } = recipe;
  const [isFavoriting, startFavoriteTransition] = useTransition();

  // Visitors keep the buttons: pressing one explains the account and offers the way in.
  const askToSignIn = (message: string) => {
    toast(message, {
      action: {
        label: "Sign in",
        onClick: () => router.push(`/sign-in?next=${encodeURIComponent(pathname)}`),
      },
    });
  };

  const handleChatWithRecipe = () => {
    const params = new URLSearchParams({
      recipe: recipe.slug,
      title: recipe.title,
    });

    router.push(`/chat?${params.toString()}`);
  };

  const handleToggleFavorite = () => {
    if (!member) {
      askToSignIn("Sign in to keep your own favorites.");

      return;
    }

    startFavoriteTransition(async () => {
      const result = await toggleFavorite(recipe.id, !isFavorite);

      if (!result.success) {
        if (result.code === "SIGN_IN_REQUIRED") {
          askToSignIn(result.error);
        } else {
          toast.error(result.error);
        }

        return;
      }

      setFavorite(recipe.id, result.data.isFavorite);
      toast.success(
        result.data.isFavorite ? "Added to your favorites" : "Removed from your favorites",
      );
    });
  };

  const handleMarkCooked = () => {
    // While the session loads, let the action decide: it answers a visitor with the same prompt.
    if (!member && !isPending) {
      askToSignIn("Sign in to record that you made this.");

      return;
    }

    markCooked();
  };

  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center", className)}>
      <StartCookingButton className="col-span-2" />

      <Button
        variant="outline"
        onClick={handleMarkCooked}
        disabled={isCooking}
        size="lg"
        className="group gap-2 sm:px-4"
      >
        <ChefHat className="size-4 transition-transform group-hover:-rotate-12" />
        I Made This
        {cookCount > 0 && (
          <span className="rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums">
            {cookCount}
          </span>
        )}
      </Button>

      <Button
        variant="outline"
        size="lg"
        onClick={handleToggleFavorite}
        disabled={isFavoriting || areFavoritesPending}
        aria-pressed={isFavorite}
        className={cn("gap-2 sm:px-4", isFavorite && "border-primary/40 text-primary")}
      >
        <Heart className={cn("size-4", isFavorite && "animate-heart-pop fill-current")} />
        {isFavorite ? "Favorited" : "Favorite"}
      </Button>

      <AddToShoppingListButton
        ingredients={recipe.ingredients}
        recipeTitle={recipe.title}
        recipeSlug={recipe.slug}
      />

      <Button variant="ghost" size="lg" onClick={handleChatWithRecipe} className="gap-2 sm:px-3">
        <MessageCircle className="size-4" />
        Ask AI
      </Button>
    </div>
  );
}
