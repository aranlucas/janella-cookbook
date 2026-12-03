"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Menu } from "lucide-react";
import { NavLink } from "./nav-link";
import Link from "next/link";
import { AddRecipeButton } from "./add-recipe-button";
import { useSignInHref, useSignOut } from "@/hooks/use-account";
import { MemberAvatar } from "@/components/member/member-avatar";
import { useMember } from "@/components/providers/member-context";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

interface NavItem {
  readonly href: string;
  readonly label: string;
}

interface MobileNavProps {
  readonly navItems: readonly NavItem[];
}

export function MobileNav({ navItems }: MobileNavProps) {
  const [isOpen, setIsOpen] = useState(false);

  const closeMenu = () => setIsOpen(false);
  const { member } = useMember();
  const signInHref = useSignInHref();
  const signOut = useSignOut();

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="text-foreground lg:hidden"
            aria-label="Open menu"
          />
        }
      >
        <Menu className="size-6" />
      </SheetTrigger>
      <SheetContent side="right" className="flex w-70 flex-col bg-background">
        <nav aria-label="Mobile" className="mbs-10 flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink key={item.href} href={item.href} variant="mobile" onClick={closeMenu}>
              {item.label}
            </NavLink>
          ))}
          <div className="mbs-6 px-4">
            <AddRecipeButton variant="mobile" onClick={closeMenu} />
          </div>
        </nav>

        <div className="mbs-auto border-bs border-border/70 p-4">
          {member ? (
            <div className="flex flex-col gap-3">
              <Link
                href={`/cooks/${member.id}`}
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-lg"
              >
                <MemberAvatar name={member.name} />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{member.name}</span>
                  <span className="block text-sm text-muted-foreground">Your recipes</span>
                </span>
              </Link>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/account"
                  onClick={closeMenu}
                  className={buttonVariants({ variant: "outline" })}
                >
                  Account
                </Link>
                <Button
                  variant="outline"
                  onClick={() => {
                    closeMenu();
                    signOut();
                  }}
                >
                  Sign out
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                Sign in to share recipes and keep favorites.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href={signInHref}
                  onClick={closeMenu}
                  className={buttonVariants({ variant: "outline" })}
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  onClick={closeMenu}
                  className={cn(buttonVariants({ variant: "secondary" }))}
                >
                  Create account
                </Link>
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
