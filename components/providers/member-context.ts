"use client";

import type { MemberRole } from "@/lib/permissions";
import { createContext, useContext } from "react";

export interface Member {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: MemberRole;
}

export interface MemberContextValue {
  /** The signed-in member, or null for a visitor (and while the session is loading). */
  readonly member: Member | null;
  readonly isPending: boolean;
  /** True until this browser knows whose favorites to show and has loaded them. */
  readonly areFavoritesPending: boolean;
  readonly isFavorite: (recipeId: string) => boolean;
  readonly setFavorite: (recipeId: string, isFavorite: boolean) => void;
}

export const MemberContext = createContext<MemberContextValue | null>(null);

export function useMember(): MemberContextValue {
  const context = useContext(MemberContext);

  if (!context) {
    throw new Error("useMember must be used within a <MemberProvider>");
  }

  return context;
}
