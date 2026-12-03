import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { createPageMetadata } from "@/lib/metadata";
import { getViewer } from "@/lib/session";
import { safeReturnPath } from "@/lib/validations";

export const metadata: Metadata = createPageMetadata({
  title: "Sign in | Janella's Kitchen",
  description: "Sign in to share recipes and keep favorites.",
  path: "/sign-in",
  noIndex: true,
});

interface PageProps {
  readonly searchParams: Promise<{ readonly next?: string | string[] }>;
}

export default async function SignInPage({ searchParams }: PageProps) {
  const next = safeReturnPath((await searchParams).next);

  if (await getViewer()) {
    redirect(next);
  }

  return <AuthPage mode="sign-in" next={next} />;
}
