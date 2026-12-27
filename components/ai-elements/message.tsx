"use client";

import type { UIMessage } from "ai";
import type { ComponentProps, HTMLAttributes } from "react";

import { cn } from "@/lib/utils";
import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import { memo } from "react";
import { Streamdown } from "streamdown";

export type MessageProps = HTMLAttributes<HTMLDivElement> & {
  readonly from: UIMessage["role"];
};

export const Message = ({ className, from, ...props }: MessageProps) => (
  <div
    className={cn(
      "group flex w-full max-w-19/20 flex-col gap-2",
      from === "user" ? "ms-auto justify-end" : undefined,
      className,
    )}
    data-from={from}
    {...props}
  />
);

export type MessageContentProps = HTMLAttributes<HTMLDivElement>;

export const MessageContent = ({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
      "group-data-[from=user]:ms-auto group-data-[from=user]:rounded-lg group-data-[from=user]:bg-secondary group-data-[from=user]:px-4 group-data-[from=user]:py-3 group-data-[from=user]:text-foreground",
      "group-data-[from=assistant]:text-foreground",
      className,
    )}
    {...props}
  >
    {children}
  </div>
);

export type MessageResponseProps = ComponentProps<typeof Streamdown>;

const streamdownPlugins = { cjk, code, math, mermaid };

export const MessageResponse = memo(
  ({ className, ...props }: Readonly<ComponentProps<typeof Streamdown>>) => (
    <Streamdown
      className={cn("size-full [&>*:first-child]:mbs-0 [&>*:last-child]:mbe-0", className)}
      plugins={streamdownPlugins}
      {...props}
    />
  ),
  (prevProps, nextProps) => prevProps.children === nextProps.children,
);

MessageResponse.displayName = "MessageResponse";
