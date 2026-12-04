"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";

/** Sign-in links keep the visitor's place, except from the sign-in pages themselves. */
export function useSignInHref(): string {
  const pathname = usePathname();

  return pathname === "/" || pathname.startsWith("/sign-")
    ? "/sign-in"
    : `/sign-in?next=${encodeURIComponent(pathname)}`;
}

/** Signs the member out, then refreshes the page they are on or moves them to `redirectTo`. */
export function useSignOut(redirectTo?: string): () => void {
  const router = useRouter();
  const [, startTransition] = useTransition();

  return () => {
    startTransition(async () => {
      const result = await authClient.signOut();

      if (result.error) {
        toast.error("Could not sign out. Check your connection and try again.");

        return;
      }

      toast.success("Signed out");

      if (redirectTo) {
        router.push(redirectTo);
      }

      router.refresh();
    });
  };
}
