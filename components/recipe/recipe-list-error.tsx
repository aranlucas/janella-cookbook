"use client";

import { EmptyState } from "@/components/layout/page-state";
import { Button } from "@/components/ui/button";

export function RecipeListError() {
  return (
    <div role="alert">
      <EmptyState
        title="Recipes couldn’t load"
        description="Please try again in a few seconds."
        action={<Button onClick={() => window.location.reload()}>Try again</Button>}
      />
    </div>
  );
}
