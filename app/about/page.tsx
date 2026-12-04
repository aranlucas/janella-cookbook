import { AppLayout } from "@/components/layout/app-layout";
import { ButtonLink } from "@/components/recipe/button-link";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "About | Cookbook",
  description: "Janella's Kitchen is a cookbook everyone writes. Here is how it works.",
  path: "/about",
});

const HOUSE_RULES = [
  "Everyone can read, search and cook from every recipe.",
  "Anyone with an account can share a recipe.",
  "A recipe is edited and removed only by the cook who shared it.",
  "Favorites are private. Each cook keeps their own list.",
];

export default function AboutPage() {
  return (
    <AppLayout
      contentType="default"
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "About", active: true },
      ]}
    >
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-7">
          <h1 className="font-display text-5xl leading-display font-semibold text-foreground sm:text-6xl lg:text-7xl">
            About the kitchen
          </h1>
          <div className="mbs-6 flex max-w-prose flex-col gap-5 text-lg leading-relaxed text-muted-foreground">
            <p>
              Janella&apos;s Kitchen began as one cook&apos;s collection: the recipes that brought
              joy to her family and friends, kept in one place so they would not be lost.
            </p>
            <p>
              Good recipes travel, though. They get passed across tables, copied onto cards and
              changed a little by every cook who makes them. So the cookbook is now open. Anyone can
              read it, and anyone who signs in can add the dishes their own table asks for again.
            </p>
            <p>
              Every recipe carries the name of the cook who shared it. Bring one in from a link, a
              photo of a recipe card, or your own notes, check it over, and it joins the library.
            </p>
          </div>
          <div className="mbs-7 flex flex-wrap gap-2.5">
            <ButtonLink href="/recipes/new" size="lg" className="px-5">
              Share a recipe
            </ButtonLink>
            <ButtonLink href="/recipes" variant="outline" size="lg" className="px-5">
              Browse the library
            </ButtonLink>
          </div>
        </div>

        <div className="flex flex-col gap-10 lg:col-span-5 lg:pbs-4">
          <figure className="rounded-3xl bg-card p-7 sm:p-9">
            <blockquote className="font-display text-3xl leading-tight font-medium text-foreground italic sm:text-4xl">
              &ldquo;Cook what you love. Share what you learn.&rdquo;
            </blockquote>
            <figcaption className="mbs-4 text-sm text-muted-foreground">Janella</figcaption>
          </figure>

          <div>
            <h2 className="font-display text-2xl font-semibold">How the library works</h2>
            <ul className="mbs-3 flex flex-col">
              {HOUSE_RULES.map((belief) => (
                <li
                  key={belief}
                  className="flex gap-3 border-be border-border/70 py-3 text-base text-foreground last:border-be-0"
                >
                  <span
                    aria-hidden="true"
                    className="mbs-2.5 size-1.5 shrink-0 rounded-full bg-primary"
                  />
                  {belief}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
