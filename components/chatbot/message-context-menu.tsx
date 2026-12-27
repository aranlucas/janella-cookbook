"use client";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { haptic } from "@/lib/haptics";
import { isAbortError } from "@/lib/error-utils";
import { Copy, Share2 } from "lucide-react";
import { type ReactNode, useCallback } from "react";
import { toast } from "sonner";

interface MessageContextMenuProps {
  readonly children: ReactNode;
  readonly messageContent: string;
}

export function MessageContextMenu({ children, messageContent }: MessageContextMenuProps) {
  const handleCopy = useCallback(() => {
    async function copy() {
      await navigator.clipboard.writeText(messageContent);
      haptic("success");
      toast.success("Copied to clipboard");
    }

    copy().catch(() => {
      toast.error("Failed to copy");
    });
  }, [messageContent]);

  const handleShare = useCallback(() => {
    if (!navigator.share) {
      handleCopy();

      return;
    }

    async function share() {
      await navigator.share({ title: "Recipe Chat", text: messageContent });
      haptic("success");
    }

    share().catch((error) => {
      if (!isAbortError(error)) {
        toast.error("Failed to share");
      }
    });
  }, [messageContent, handleCopy]);

  // The trigger opens on a right click and on a 500 ms touch press.
  const handleOpenChange = useCallback((open: boolean) => {
    if (open) {
      haptic("medium");
    }
  }, []);

  return (
    <ContextMenu onOpenChange={handleOpenChange}>
      <ContextMenuTrigger className="touch-pan-y">{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuItem onClick={handleCopy}>
          <Copy className="me-2 size-4" />
          Copy text
        </ContextMenuItem>
        <ContextMenuItem onClick={handleShare}>
          <Share2 className="me-2 size-4" />
          Share
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
