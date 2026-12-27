"use client";

import { createContext, useContext } from "react";
import type { ShoppingListItem } from "@/lib/session-store";

export interface SessionContextValue {
  readonly items: readonly ShoppingListItem[];
  readonly add: (items: readonly Omit<ShoppingListItem, "id" | "checked" | "addedAt">[]) => void;
  readonly remove: (id: string) => void;
  readonly toggle: (id: string) => void;
  readonly clear: () => void;
  readonly clearChecked: () => void;
  readonly count: number;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useShoppingList(): SessionContextValue {
  const ctx = useContext(SessionContext);

  if (!ctx) {
    throw new Error("useShoppingList must be used within a <SessionProvider>");
  }

  return ctx;
}
