import { LegalPage } from "@/components/layout/legal-page";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Privacy Policy | Cookbook",
  description: "What Janella's Kitchen stores about members and visitors, and why.",
  path: "/privacy",
});

export default function PrivacyPage() {
  const sections = [
    {
      id: "introduction",
      title: "Introduction",
      body: 'Janella\'s Kitchen ("we," "our," or "us") respects your privacy. This Privacy Policy explains how we collect, use, and act on your personal information when you visit our website.',
    },
    {
      id: "visitors",
      title: "Reading Without an Account",
      body: "You can read, search and cook from every recipe without an account. We do not use advertising or tracking cookies. Your shopping list and unsaved recipe drafts stay in your own browser.",
    },
    {
      id: "information",
      title: "Information We Collect",
      body: "When you create an account we store the name and email address you give us and a hashed version of your password; we never store the password itself. While you are signed in we keep a session cookie in your browser, and a session record with its expiry time, IP address and browser type so you can stay signed in and we can limit abuse. We also store the recipes you share, the recipes you favorite, and how often each recipe has been cooked.",
    },
    {
      id: "public",
      title: "What Other People See",
      body: "The recipes you share are public, and your name appears on them and on your cook page. Your email address, password and favorites are never shown to other members or visitors.",
    },
    {
      id: "processing",
      title: "Recipe Imports and the Assistant",
      body: "When you import a recipe, estimate nutrition or use the kitchen assistant, the link, text or photo you submit is sent to an AI model provider to be read. Do not submit anything you would not want processed that way.",
    },
    {
      id: "removal",
      title: "Changing or Removing Your Data",
      body: "You can change your name and password on your account page, and edit or delete any recipe you shared. To delete your account and the data tied to it, contact us.",
    },
    {
      id: "contact",
      title: "Contact Us",
      body: "If you have any questions about this Privacy Policy, please contact us.",
    },
  ] as const;

  return <LegalPage title="Privacy Policy" updated="December 2026" sections={sections} />;
}
