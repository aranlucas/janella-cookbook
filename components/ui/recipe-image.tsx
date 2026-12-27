"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { recipeImageSrc } from "@/lib/image-url";
import { cn } from "@/lib/utils";

const BLUR_DATA_URL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 12'%3E%3Crect width='16' height='12' fill='%23e8ddd4'/%3E%3C/svg%3E";

interface RecipeImageProps {
  readonly src: string | null | undefined;
  readonly alt: string;
  readonly sizes?: string;
  readonly priority?: boolean;
  readonly className?: string;
  readonly fallbackEmoji?: string;
}

export function RecipeImage({ src, ...props }: RecipeImageProps) {
  const url = recipeImageSrc(src);

  return <RecipeImageRenderer key={url} src={url} {...props} />;
}

function RecipeImageRenderer({
  src,
  alt,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  priority = false,
  className,
  fallbackEmoji = "🍽️",
}: RecipeImageProps) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    if (!src || status !== "loading") {
      return;
    }

    const timeout = window.setTimeout(() => {
      setStatus((current) => (current === "loading" ? "failed" : current));
    }, 8000);

    return () => window.clearTimeout(timeout);
  }, [src, status]);

  if (!src || status === "failed") {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-muted/30">
        <span className="text-6xl opacity-30 md:text-8xl">{fallbackEmoji}</span>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden">
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        placeholder="blur"
        blurDataURL={BLUR_DATA_URL}
        referrerPolicy="no-referrer"
        className={cn(
          "object-cover transition-opacity duration-300",
          status === "loading" ? "opacity-0" : "opacity-100",
          className,
        )}
        onLoad={() => setStatus("ready")}
        onError={() => setStatus("failed")}
      />
      {status === "loading" && <div className="absolute inset-0 animate-pulse bg-muted/30" />}
    </div>
  );
}
