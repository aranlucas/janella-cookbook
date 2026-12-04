"use client";

import Link from "next/link";
import { BookOpen, Heart, LogOut, Settings } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MemberAvatar } from "@/components/member/member-avatar";
import { useMember } from "@/components/providers/member-context";
import { useSignInHref, useSignOut } from "@/hooks/use-account";
import { cn } from "@/lib/utils";

export function UserMenu() {
  const { member, isPending } = useMember();
  const signInHref = useSignInHref();
  const signOut = useSignOut();

  // Hold the slot while the session loads so the header does not shift.
  if (isPending) {
    return <span aria-hidden="true" className="size-9 rounded-full bg-muted" />;
  }

  if (!member) {
    return (
      <Link
        href={signInHref}
        className={cn(buttonVariants({ variant: "ghost" }), "hidden px-3 sm:inline-flex")}
      >
        Sign in
      </Link>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${member.name}`}
        className="rounded-full transition-opacity hover:opacity-85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <MemberAvatar name={member.name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-60 min-w-60 rounded-xl p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1.5">
            <span className="block truncate font-display text-lg leading-tight font-semibold text-foreground">
              {member.name}
            </span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {member.email}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href={`/cooks/${member.id}`} />}>
          <BookOpen aria-hidden="true" /> Your recipes
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/favorites" />}>
          <Heart aria-hidden="true" /> Your favorites
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/account" />}>
          <Settings aria-hidden="true" /> Account
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOut aria-hidden="true" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
