import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AccountSettings } from "@/components/auth/account-settings";
import { AppLayout } from "@/components/layout/app-layout";
import { ButtonLink } from "@/components/recipe/button-link";
import { auth } from "@/lib/auth";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Your Account | Janella's Kitchen",
  description: "Change the name on your recipes and your password.",
  path: "/account",
  noIndex: true,
});

export default async function AccountPage() {
  // The full session is read here because this is the one page that shows a member their email.
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/sign-in?next=%2Faccount");
  }

  return (
    <AppLayout
      contentType="form"
      contentMaxWidth="xl"
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Account", active: true },
      ]}
      pageHeader={{
        title: "Your account",
        description: "The name on your recipes, and how you sign in.",
        actions: (
          <ButtonLink
            href={`/cooks/${session.user.id}`}
            variant="outline"
            size="lg"
            className="px-5"
          >
            Your recipes
          </ButtonLink>
        ),
      }}
    >
      <AccountSettings name={session.user.name} email={session.user.email} />
    </AppLayout>
  );
}
