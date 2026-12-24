import type { Metadata } from "next";
import { Suspense } from "react";
import localFont from "next/font/local";
import { TimerDock } from "@/components/cook-mode/timer-dock";
import { Toaster } from "@/components/ui/sonner";
import { SessionProvider } from "@/components/providers/session-provider";
import { MemberProvider } from "@/components/providers/member-provider";
import { createPageMetadata } from "@/lib/metadata";
import "./globals.css";

// Self-hosted so builds never depend on the Google Fonts API, and preloaded
// with metric-matched fallbacks so the display type doesn't jump on load.
const fraunces = localFont({
  src: [
    { path: "./fonts/Fraunces-Variable.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/Fraunces-Italic-Variable.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const outfit = localFont({
  src: "./fonts/Outfit-Variable.woff2",
  weight: "100 900",
  variable: "--font-outfit",
  display: "swap",
});

type RootLayoutProps = Readonly<{ readonly children: React.ReactNode }>;

export const metadata: Metadata = {
  ...createPageMetadata({
    title: "Janella's Kitchen - A cookbook everyone writes",
    description:
      "An open recipe library. Read and cook from every recipe, then sign in to share your own.",
    path: "/",
  }),
  keywords: ["cookbook", "recipes", "cooking", "community recipes", "food"],
};

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" className={`${fraunces.variable} ${outfit.variable}`}>
      <body className="font-sans antialiased">
        <MemberProvider>
          <SessionProvider>{children}</SessionProvider>
        </MemberProvider>
        {/* Reads the address, which prerendered pages do not have yet. */}
        <Suspense>
          <TimerDock />
        </Suspense>
        <Toaster />
      </body>
    </html>
  );
}
