import { LegalPage } from "@/components/layout/legal-page";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Terms of Service | Cookbook",
  description: "Terms and conditions for using Janella Cookbook.",
  path: "/terms",
});

export default function TermsPage() {
  const sections = [
    {
      id: "agreement",
      title: "Agreement to Terms",
      body: "By accessing or using Janella's Kitchen, you agree to be bound by these Terms of Service. If you disagree with any part of the terms, then you may not access the service.",
    },
    {
      id: "accounts",
      title: "Accounts",
      body: "Reading the library needs no account. Sharing recipes, keeping favorites and using the kitchen assistant do. Keep your password to yourself; you are responsible for what is done with your account.",
    },
    {
      id: "contributions",
      title: "What You Share",
      body: "Recipes you share are published to everyone under your name. Share only recipes you are free to share, credit the source when a recipe came from somewhere else, and keep it about food. You can edit or delete your recipes at any time. We may remove recipes or accounts that are abusive, unlawful or spam.",
    },
    {
      id: "content",
      title: "Content",
      body: 'Recipes come from members of the community and are for informational purposes only. They are provided "as is" and we make no guarantees regarding the outcome. Check ingredients against your own allergies and dietary needs.',
    },
    {
      id: "changes",
      title: "Changes",
      body: "We reserve the right to modify or replace these Terms at any time.",
    },
  ] as const;

  return <LegalPage title="Terms of Service" updated="December 2026" sections={sections} />;
}
