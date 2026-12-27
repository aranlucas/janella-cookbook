import * as React from "react";
import { Header } from "./header";
import { Footer } from "./footer";
import { BreadcrumbNav, type BreadcrumbNavItem } from "./breadcrumb-nav";
import { cn } from "@/lib/utils";

type ContentMaxWidth = "xl" | "4xl" | "5xl" | "full";

const maxWidthClasses: Record<ContentMaxWidth, string> = {
  xl: "max-w-xl",
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
  full: "max-w-full",
};

interface PageHeaderConfig {
  readonly title: string;
  readonly description?: string;
  /** Optional actions to render in the header (e.g., buttons) */
  readonly actions?: React.ReactNode;
  /** Additional content below title/description (e.g., search bar) */
  readonly children?: React.ReactNode;
}

interface PageHeaderProps extends PageHeaderConfig {
  readonly breadcrumbs?: readonly BreadcrumbNavItem[];
}

interface AppLayoutProps {
  readonly breadcrumbs?: readonly BreadcrumbNavItem[];
  readonly pageHeader?: PageHeaderConfig;
  readonly children: React.ReactNode;
  readonly contentMaxWidth?: ContentMaxWidth;
  /** Whether to skip the standard content wrapper (for custom layouts like home page) */
  readonly customContent?: boolean;
  /** Title for the form layout */
  readonly title?: string;
  /** Description for the form layout */
  readonly description?: string;
  /** Header children for the listing layout */
  readonly headerChildren?: React.ReactNode;
  readonly contentType?: "default" | "form" | "table" | "cards";
}

function PageHeader({ title, description, actions, breadcrumbs, children }: PageHeaderProps) {
  return (
    <section className="border-be border-border/70 pbs-5 pbe-6 sm:pbs-6 sm:pbe-7">
      <div className="container">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <BreadcrumbNav
            items={breadcrumbs}
            className="mbe-4 text-muted-foreground sm:mbe-5 [&_[data-slot=breadcrumb-list]]:text-sm"
          />
        )}
        <div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-3xl">
              <h1 className="font-display text-4xl leading-display font-semibold text-foreground sm:text-5xl md:text-6xl">
                {title}
              </h1>
              {description && (
                <p className="mbs-2 text-base text-muted-foreground sm:mbs-3 sm:text-lg">
                  {description}
                </p>
              )}
            </div>
            {actions && <div className="shrink-0">{actions}</div>}
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}

/**
 * Consistent page layout component inspired by AWS Cloudscape AppLayout.
 * Provides standard slots for breadcrumbs, page header, and content areas.
 */
export function AppLayout({
  breadcrumbs,
  pageHeader,
  children,
  contentMaxWidth = "full",
  customContent = false,
  title,
  description,
  headerChildren,
  contentType = "default",
}: Readonly<AppLayoutProps>) {
  if ((contentType === "table" || contentType === "cards" || contentType === "form") && title) {
    pageHeader = {
      title,
      description,
      children: headerChildren,
    };
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />

      <div className="flex flex-1">
        <main className="min-w-0 flex-1">
          {pageHeader ? (
            <PageHeader {...pageHeader} breadcrumbs={breadcrumbs} />
          ) : (
            breadcrumbs &&
            breadcrumbs.length > 0 && (
              <div className="container pbs-6">
                <BreadcrumbNav items={breadcrumbs} />
              </div>
            )
          )}

          {customContent ? (
            children
          ) : (
            <section className={cn("py-6 sm:py-8", contentType === "form" && "py-5 sm:py-7")}>
              <div className="container">
                <div className={cn(contentMaxWidth !== "full" && maxWidthClasses[contentMaxWidth])}>
                  {children}
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
      <Footer />
    </div>
  );
}
