"use client";

import { createContext, useContext } from "react";

/** In the address, so a reload stays in cook mode and Back leaves it for the recipe page. */
export const COOK_PARAM = "cook";

export interface CookModeControls {
  /** Where the cook left off, counted from 1. Null when there is nothing to resume. */
  readonly resumeStep: number | null;
  readonly open: () => void;
  readonly startOver: () => void;
}

export const CookModeContext = createContext<CookModeControls | null>(null);

/** Null when the recipe has no steps to cook through. */
export function useCookMode(): CookModeControls | null {
  return useContext(CookModeContext);
}
