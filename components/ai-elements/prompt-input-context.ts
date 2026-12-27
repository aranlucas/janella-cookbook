"use client";

import type { FileUIPart } from "ai";
import { createContext, useContext, type RefObject } from "react";

export type PromptInputFile = FileUIPart & { id: string };

export interface AttachmentsContext {
  readonly files: readonly PromptInputFile[];
  readonly add: (files: readonly File[] | FileList) => void;
  readonly remove: (id: string) => void;
  readonly clear: () => void;
  readonly openFileDialog: () => void;
  readonly fileInputRef: RefObject<HTMLInputElement | null>;
}

export interface TextInputContext {
  readonly value: string;
  readonly setInput: (value: string) => void;
  readonly clear: () => void;
}

export interface PromptInputControllerProps {
  readonly textInput: TextInputContext;
  readonly attachments: Omit<AttachmentsContext, "add"> & {
    readonly add: (files: readonly File[] | FileList, limit?: number) => number;
  };
  readonly registerFileInput: (ref: RefObject<HTMLInputElement | null>, open: () => void) => void;
}

export const PromptInputController = createContext<PromptInputControllerProps | null>(null);

export const LocalAttachmentsContext = createContext<AttachmentsContext | null>(null);

export const useOptionalPromptInputController = () => useContext(PromptInputController);

export const usePromptInputAttachments = () => {
  const context = useContext(LocalAttachmentsContext);

  if (!context) {
    throw new Error("usePromptInputAttachments must be used within a PromptInput");
  }

  return context;
};
