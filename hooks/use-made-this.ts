"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { markAsCooked } from "@/lib/actions";

export interface MadeThis {
  readonly markCooked: () => void;
  readonly isSaving: boolean;
  /** Recorded since this was shown. */
  readonly isRecorded: boolean;
}

/** Records that a member cooked the recipe. Saving also refreshes the count on the page. */
export function useMadeThis(recipeId: string): MadeThis {
  const router = useRouter();
  const pathname = usePathname();
  const [isRecorded, setIsRecorded] = useState(false);
  const [isSaving, startTransition] = useTransition();

  const markCooked = () => {
    startTransition(async () => {
      const result = await markAsCooked(recipeId);

      if (result.success) {
        setIsRecorded(true);
        toast.success("Recipe marked as cooked!");
      } else if (result.code === "SIGN_IN_REQUIRED") {
        toast(result.error, {
          action: {
            label: "Sign in",
            onClick: () => router.push(`/sign-in?next=${encodeURIComponent(pathname)}`),
          },
        });
      } else {
        toast.error(result.error);
      }
    });
  };

  return { markCooked, isSaving, isRecorded };
}
