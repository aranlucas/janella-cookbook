import { cn } from "@/lib/utils";

interface MemberAvatarProps {
  readonly name: string;
  readonly className?: string;
}

/** A cook's initial on the kitchen's moss green. Decorative: the name is always shown or labelled nearby. */
export function MemberAvatar({ name, className }: MemberAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-display text-base leading-none font-semibold text-accent-foreground",
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
