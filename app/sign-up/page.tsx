import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { createPageMetadata } from "@/lib/metadata";
import { getViewer } from "@/lib/session";
import { safeReturnPath } from "@/lib/validations";

export const metadata: Metadata = createPageMetadata({
  title: "Create an account | Janella's Kitchen",
  description: "Create an account to share recipes with the library.",
  path: "/sign-up",
  noIndex: true,
});

interface PageProps {
  readonly searchParams: Promise<{ readonly next?: string | string[] }>;
}

export default async function SignUpPage({ searchParams }: PageProps) {
  const next = safeReturnPath((await searchParams).next);

  if (await getViewer()) {
    redirect(next);
  }

  return <AuthPage mode="sign-up" next={next} />;
}
