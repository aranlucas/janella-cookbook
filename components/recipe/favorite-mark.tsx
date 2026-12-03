"use client";

import { Heart } from "lucide-react";
import { useMember } from "@/components/providers/member-context";

interface FavoriteMarkProps {
  readonly recipeId: string;
}

/** Inline "Favorite" marker for server-rendered lists; shown only to the member who favorited the recipe. */
export function FavoriteMark({ recipeId }: FavoriteMarkProps) {
  const { isFavorite } = useMember();

  if (!isFavorite(recipeId)) {
    return null;
  }

  return (
    <span className="inline-flex items-center gap-1 text-primary">
      <Heart className="size-3.5 fill-current" aria-hidden="true" />
      Favorite
    </span>
  );
}
