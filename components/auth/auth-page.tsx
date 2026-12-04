import { AuthForm } from "./auth-form";
import { AppLayout } from "@/components/layout/app-layout";

interface AuthPageProps {
  readonly mode: "sign-in" | "sign-up";
  readonly next: string;
}

const COPY = {
  "sign-in": {
    title: "Welcome back",
    lead: "Sign in to share recipes, keep favorites and record what you cook.",
  },
  "sign-up": {
    title: "Pull up a chair",
    lead: "The library is open to read. An account lets you add to it.",
  },
} as const;

const MEMBER_CAN = [
  "Share recipes from a link, a photo, pasted text or your own notes",
  "Edit and remove the recipes you shared",
  "Keep a favorites list that is yours alone",
  "Mark what you cooked and ask the kitchen assistant",
];

/** Shared layout for signing in and creating an account. */
export function AuthPage({ mode, next }: AuthPageProps) {
  const copy = COPY[mode];

  return (
    <AppLayout customContent>
      <section className="container grid gap-8 py-8 sm:py-12 lg:grid-cols-12 lg:gap-14 lg:py-16">
        <div className="lg:col-span-5">
          <h1 className="font-display text-5xl leading-display font-semibold text-foreground sm:text-6xl">
            {copy.title}
          </h1>
          <p className="mbs-3 max-w-md text-lg text-muted-foreground">{copy.lead}</p>
          <div className="mbs-7 max-w-md">
            <AuthForm mode={mode} next={next} />
          </div>
        </div>

        <aside className="rounded-3xl bg-accent p-7 text-accent-foreground sm:p-10 lg:col-span-6 lg:col-start-7 lg:self-start">
          <p className="font-display text-3xl leading-tight font-medium italic sm:text-4xl">
            Everyone reads. Members write.
          </p>
          <p className="mbs-4 max-w-md text-base text-accent-foreground/85">
            Every recipe here can be read, searched and cooked without an account. With one, you
            can:
          </p>
          <ul className="mbs-4 flex flex-col">
            {MEMBER_CAN.map((item) => (
              <li
                key={item}
                className="flex gap-3 border-bs border-accent-foreground/20 py-3 text-base"
              >
                <span
                  aria-hidden="true"
                  className="mbs-2.5 size-1.5 shrink-0 rounded-full bg-highlight"
                />
                {item}
              </li>
            ))}
          </ul>
        </aside>
      </section>
    </AppLayout>
  );
}
