"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MemberContext, type MemberContextValue } from "./member-context";
import { authClient } from "@/lib/auth-client";
import { getMyFavoriteIds } from "@/lib/actions";

interface LoadedFavorites {
  readonly memberId: string;
  readonly ids: ReadonlySet<string>;
}

interface MemberProviderProps {
  readonly children: React.ReactNode;
}

/**
 * Account state for client components. Browsing pages are cached and identical for everyone,
 * so who is signed in and which recipes they have favorited are read here, in the browser.
 */
export function MemberProvider({ children }: MemberProviderProps) {
  const { data, isPending } = authClient.useSession();
  const memberId = data?.user.id;
  const [loaded, setLoaded] = useState<LoadedFavorites | null>(null);

  useEffect(() => {
    if (!memberId) {
      return () => {};
    }

    let cancelled = false;

    void getMyFavoriteIds()
      .then((ids) => {
        if (!cancelled) {
          setLoaded({ memberId, ids: new Set(ids) });
        }

        return ids;
      })
      .catch(() => {
        // Hearts are a convenience. Show none, so the favorite button still works.
        if (!cancelled) {
          setLoaded({ memberId, ids: new Set() });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [memberId]);

  const setFavorite = useCallback(
    (recipeId: string, isFavorite: boolean) => {
      if (!memberId) {
        return;
      }

      setLoaded((current) => {
        const ids = new Set(current?.memberId === memberId ? current.ids : []);

        if (isFavorite) {
          ids.add(recipeId);
        } else {
          ids.delete(recipeId);
        }

        return { memberId, ids };
      });
    },
    [memberId],
  );

  const value = useMemo<MemberContextValue>(() => {
    // Favorites loaded for a previous account are never shown to the next one.
    const ids = loaded && loaded.memberId === memberId ? loaded.ids : null;

    return {
      member: data
        ? {
            id: data.user.id,
            name: data.user.name,
            email: data.user.email,
            role: data.user.role === "admin" ? "admin" : "member",
          }
        : null,
      isPending,
      areFavoritesPending: isPending || (memberId !== undefined && ids === null),
      isFavorite: (recipeId) => ids?.has(recipeId) ?? false,
      setFavorite,
    };
  }, [data, isPending, loaded, memberId, setFavorite]);

  return <MemberContext.Provider value={value}>{children}</MemberContext.Provider>;
}
