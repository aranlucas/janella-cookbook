import * as React from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { cn } from "@/lib/utils";

export interface BreadcrumbNavItem {
  label: string;
  href?: string;
  active?: boolean;
}

interface BreadcrumbNavProps {
  readonly items: readonly BreadcrumbNavItem[];
  readonly className?: string;
}

export function BreadcrumbNav({ items, className }: Readonly<BreadcrumbNavProps>) {
  return (
    <Breadcrumb
      className={cn(
        "no-print [&_[data-slot=breadcrumb-list]]:text-muted-foreground/95 [&_[data-slot=breadcrumb-page]]:font-medium [&_[data-slot=breadcrumb-separator]]:text-muted-foreground/80",
        className,
      )}
    >
      <BreadcrumbList>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;

          return (
            <React.Fragment key={item.label}>
              <BreadcrumbItem>
                {item.active || isLast || !item.href ? (
                  <BreadcrumbPage>{item.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={item.href}>{item.label}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {!isLast && <BreadcrumbSeparator />}
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
