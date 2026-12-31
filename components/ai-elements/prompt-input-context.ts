"use client";

import type { FileUIPart } from "ai";
import { createContext, useContext } from "react";

export type PromptInputFile = FileUIPart & { id: string };

export interface AttachmentsContext {
  readonly files: readonly PromptInputFile[];
  readonly add: (files: readonly File[] | FileList) => void;
  readonly remove: (id: string) => void;
  readonly openFileDialog: () => void;
}

export const LocalAttachmentsContext = createContext<AttachmentsContext | null>(null);

export const usePromptInputAttachments = () => {
  const context = useContext(LocalAttachmentsContext);

  if (!context) {
    throw new Error("usePromptInputAttachments must be used within a PromptInput");
  }

  return context;
};
