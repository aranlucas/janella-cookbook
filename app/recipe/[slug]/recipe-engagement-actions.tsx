"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart, ChefHat, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { toggleFavorite, markAsCooked } from "@/lib/actions";
import { AddToShoppingListButton } from "@/components/shopping/add-to-shopping-list-button";
import { useMember } from "@/components/providers/member-context";
import type { RecipeWithRelations } from "@/types/recipe";
import { cn } from "@/lib/utils";

interface RecipeEngagementActionsProps {
  readonly recipe: RecipeWithRelations;
  /** Whether the signed-in member has favorited this recipe. */
  readonly initialFavorite: boolean;
  readonly signedIn: boolean;
  readonly className?: string;
}

export function RecipeEngagementActions({
  recipe,
  initialFavorite,
  signedIn,
  className,
}: RecipeEngagementActionsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { setFavorite } = useMember();
  const [isFavorite, setIsFavorite] = useState(initialFavorite);
  const [cookCount, setCookCount] = useState(recipe.cookCount);
  const [isFavoriting, startFavoriteTransition] = useTransition();
  const [isCooking, startCookTransition] = useTransition();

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
    if (!signedIn) {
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

      setIsFavorite(result.data.isFavorite);
      setFavorite(recipe.id, result.data.isFavorite);
      toast.success(
        result.data.isFavorite ? "Added to your favorites" : "Removed from your favorites",
      );
    });
  };

  const handleMarkCooked = () => {
    if (!signedIn) {
      askToSignIn("Sign in to record that you made this.");

      return;
    }

    startCookTransition(async () => {
      const result = await markAsCooked(recipe.id);

      if (!result.success) {
        if (result.code === "SIGN_IN_REQUIRED") {
          askToSignIn(result.error);
        } else {
          toast.error(result.error);
        }

        return;
      }

      setCookCount(result.data.cookCount);
      toast.success("Recipe marked as cooked!");
    });
  };

  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center", className)}>
      <Button
        onClick={handleMarkCooked}
        disabled={isCooking}
        size="lg"
        className="group gap-2 sm:px-4"
      >
        <ChefHat className="size-4 transition-transform group-hover:-rotate-12" />
        I Made This
        {cookCount > 0 && (
          <span className="rounded-full bg-primary-foreground/20 px-1.5 text-xs font-semibold tabular-nums">
            {cookCount}
          </span>
        )}
      </Button>

      <Button
        variant="outline"
        size="lg"
        onClick={handleToggleFavorite}
        disabled={isFavoriting}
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
