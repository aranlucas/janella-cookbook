"use client";

import { ButtonLink } from "@/components/recipe/button-link";
import { useMember } from "@/components/providers/member-context";

const STEPS = [
  {
    title: "Bring it in",
    detail: "Paste a link or a YouTube video, snap a recipe card, or write it out yourself.",
  },
  {
    title: "Check it",
    detail: "Review every quantity and step first. Nothing is shared until you save.",
  },
  {
    title: "Share it",
    detail: "It joins the library under your name. Only you can change or remove it.",
  },
] as const;

/**
 * The invitation to contribute. The home page is cached for everyone, so the calls to action
 * adapt to the signed-in member here in the browser.
 */
export function JoinBand() {
  const { member, isPending } = useMember();

  return (
    <section className="container py-8 sm:py-10">
      <div className="grid gap-8 rounded-3xl bg-accent p-6 text-accent-foreground sm:p-10 lg:grid-cols-12 lg:gap-10 lg:p-12">
        <div className="lg:col-span-5">
          <h2 className="font-display text-4xl leading-display font-semibold sm:text-5xl">
            The table is open.
          </h2>
          <p className="mbs-4 max-w-md text-lg text-accent-foreground/85">
            {member
              ? "Every recipe here is free to read, search and cook, and the cookbook is yours to write in. Bring the next one."
              : "Every recipe here is free to read, search and cook. Sign in and the cookbook is yours to write in, too."}
          </p>
          {/* The buttons hold their space while the session loads, so the band never jumps. */}
          <div className="mbs-6 flex min-h-10 flex-wrap items-center gap-2.5">
            {!isPending &&
              (member ? (
                <ButtonLink
                  href="/recipes/new"
                  size="lg"
                  className="bg-highlight px-5 text-highlight-foreground hover:bg-highlight/85"
                >
                  Share a recipe
                </ButtonLink>
              ) : (
                <>
                  <ButtonLink
                    href="/sign-up"
                    size="lg"
                    className="bg-highlight px-5 text-highlight-foreground hover:bg-highlight/85"
                  >
                    Create an account
                  </ButtonLink>
                  <ButtonLink
                    href="/sign-in"
                    size="lg"
                    variant="ghost"
                    className="px-4 text-accent-foreground hover:bg-accent-foreground/10 hover:text-accent-foreground"
                  >
                    Sign in
                  </ButtonLink>
                </>
              ))}
          </div>
        </div>

        <ol className="flex flex-col lg:col-span-6 lg:col-start-7">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="flex gap-5 border-bs border-accent-foreground/20 py-4 first:border-bs-0 first:pbs-0 last:pbe-0"
            >
              <span
                aria-hidden="true"
                className="w-8 shrink-0 font-display text-4xl leading-none font-semibold text-highlight"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="font-display text-2xl leading-tight font-semibold">{step.title}</h3>
                <p className="mbs-1 text-base text-accent-foreground/85">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
