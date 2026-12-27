"use client";

import type { ChatStatus, FileUIPart } from "ai";
import type {
  ChangeEvent,
  ChangeEventHandler,
  ClipboardEventHandler,
  ComponentProps,
  FormEvent,
  FormEventHandler,
  HTMLAttributes,
  KeyboardEventHandler,
  PropsWithChildren,
  RefObject,
} from "react";

import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { z } from "zod";
import {
  LocalAttachmentsContext,
  PromptInputController,
  useOptionalPromptInputController,
  usePromptInputAttachments,
} from "@/components/ai-elements/prompt-input-context";
import type {
  AttachmentsContext,
  PromptInputControllerProps,
  PromptInputFile,
} from "@/components/ai-elements/prompt-input-context";
import { CornerDownLeftIcon, ImageIcon, PlusIcon, SquareIcon, XIcon } from "lucide-react";
import { nanoid } from "nanoid";
import { Children, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

// ============================================================================
// Helpers
// ============================================================================

const convertBlobUrlToDataUrl = async (url: string): Promise<string | null> => {
  try {
    const response = await fetch(url);

    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();

    // FileReader uses callback-based API, wrapping in Promise is necessary
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = z.string().safeParse(reader.result);

        resolve(result.success ? result.data : null);
      };

      reader.addEventListener("error", () => resolve(null), { once: true });
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

interface AttachmentEntry {
  readonly file: PromptInputFile;
  readonly release: () => void;
}

function useAttachmentFiles() {
  const [files, setFiles] = useState<PromptInputFile[]>([]);
  const entries = useRef(new Map<string, AttachmentEntry>());

  const add = useCallback((incoming: readonly File[] | FileList, limit?: number) => {
    const available =
      limit === undefined ? incoming.length : Math.max(0, limit - entries.current.size);

    const accepted = Array.from(incoming).slice(0, available);

    for (const file of accepted) {
      const id = nanoid();
      const url = URL.createObjectURL(file);
      entries.current.set(id, {
        file: { id, url, type: "file", filename: file.name, mediaType: file.type },
        release: () => URL.revokeObjectURL(url),
      });
    }

    if (accepted.length) {
      setFiles(Array.from(entries.current.values(), (entry) => entry.file));
    }

    return accepted.length;
  }, []);

  const remove = useCallback((id: string) => {
    entries.current.get(id)?.release();

    if (entries.current.delete(id)) {
      setFiles(Array.from(entries.current.values(), (entry) => entry.file));
    }
  }, []);

  const releaseAll = useCallback(() => {
    for (const entry of entries.current.values()) {
      entry.release();
    }

    entries.current.clear();
  }, []);

  useEffect(() => releaseAll, [releaseAll]);

  const clear = useCallback(() => {
    releaseAll();
    setFiles([]);
  }, [releaseAll]);

  return { files, add, remove, clear };
}

export type PromptInputProviderProps = PropsWithChildren<{
  readonly initialInput?: string;
}>;

/**
 * Optional global provider that lifts PromptInput state outside of PromptInput.
 * If you don't use it, PromptInput stays fully self-managed.
 */
export const PromptInputProvider = ({
  initialInput: initialTextInput = "",
  children,
}: Readonly<PromptInputProviderProps>) => {
  // ----- textInput state
  const [textInput, setTextInput] = useState(initialTextInput);
  const clearInput = useCallback(() => setTextInput(""), []);

  // ----- attachments state (global when wrapped)
  const { files: attachmentFiles, add, remove, clear } = useAttachmentFiles();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const openRef = useRef<() => void>(() => {});

  const openFileDialog = useCallback(() => {
    openRef.current?.();
  }, []);

  const attachments = useMemo<PromptInputControllerProps["attachments"]>(
    () => ({
      add,
      clear,
      fileInputRef,
      files: attachmentFiles,
      openFileDialog,
      remove,
    }),
    [attachmentFiles, add, remove, clear, openFileDialog],
  );

  const registerFileInput = useCallback(
    (ref: RefObject<HTMLInputElement | null>, open: () => void) => {
      fileInputRef.current = ref.current;
      openRef.current = open;
    },
    [],
  );

  const controller = useMemo<PromptInputControllerProps>(
    () => ({
      registerFileInput,
      attachments,
      textInput: {
        clear: clearInput,
        setInput: setTextInput,
        value: textInput,
      },
    }),
    [textInput, clearInput, attachments, registerFileInput],
  );

  return (
    <PromptInputController.Provider value={controller}>{children}</PromptInputController.Provider>
  );
};

export type PromptInputActionAddAttachmentsProps = ComponentProps<typeof DropdownMenuItem> & {
  readonly label?: string;
};

export const PromptInputActionAddAttachments = ({
  label = "Add photos or files",
  ...props
}: PromptInputActionAddAttachmentsProps) => {
  const attachments = usePromptInputAttachments();

  // Base UI menu items report activation through onClick. They never fire a Radix-style onSelect.
  const handleClick = useCallback(() => {
    attachments.openFileDialog();
  }, [attachments]);

  return (
    <DropdownMenuItem {...props} onClick={handleClick}>
      <ImageIcon className="me-2 size-4" /> {label}
    </DropdownMenuItem>
  );
};

export interface PromptInputMessage {
  readonly text: string;
  readonly files: readonly FileUIPart[];
}

export type PromptInputProps = Omit<HTMLAttributes<HTMLFormElement>, "onSubmit" | "onError"> & {
  // e.g., "image/*" or leave undefined for any
  readonly accept?: string;
  readonly multiple?: boolean;
  // When true, accepts drops anywhere on document. Default false (opt-in).
  readonly globalDrop?: boolean;
  // Minimal constraints
  readonly maxFiles?: number;
  readonly onError?: (
    err: Readonly<{
      code: "max_files" | "accept";
      message: string;
    }>,
  ) => void;
  readonly onSubmit: (
    message: PromptInputMessage,
    event: FormEvent<HTMLFormElement>,
  ) => void | Promise<void>;
};

function useAttachmentDrop(
  formRef: RefObject<HTMLFormElement | null>,
  globalDrop: boolean | undefined,
  add: AttachmentsContext["add"],
) {
  const onFiles = useEffectEvent(add);
  useEffect(() => {
    const target: EventTarget | null = globalDrop ? document : formRef.current;

    if (!target) {
      return () => {};
    }

    const onDragOver = (e: Event) => {
      if (!(e instanceof DragEvent)) {
        return;
      }

      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
      }
    };

    const onDrop = (e: Event) => {
      if (!(e instanceof DragEvent)) {
        return;
      }

      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
      }

      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        onFiles(e.dataTransfer.files);
      }
    };

    target.addEventListener("dragover", onDragOver);
    target.addEventListener("drop", onDrop);

    return () => {
      target.removeEventListener("dragover", onDragOver);
      target.removeEventListener("drop", onDrop);
    };
  }, [globalDrop, formRef]);
}

export const PromptInput = ({
  className,
  accept,
  multiple,
  globalDrop,
  maxFiles,
  onError,
  onSubmit,
  children,
  ...props
}: Readonly<PromptInputProps>) => {
  const controller = useOptionalPromptInputController();
  const usingProvider = !!controller;

  const inputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const local = useAttachmentFiles();

  const {
    files,
    add: addFiles,
    remove,
    clear: clearAttachments,
  } = controller?.attachments ?? local;

  const openFileDialogLocal = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const matchesAccept = useCallback(
    (f: File) => {
      if (!accept || accept.trim() === "") {
        return true;
      }

      const patterns = accept
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      return patterns.some((pattern) => {
        if (pattern.endsWith("/*")) {
          // e.g: image/* -> image/
          const prefix = pattern.slice(0, -1);

          return f.type.startsWith(prefix);
        }

        return f.type === pattern;
      });
    },
    [accept],
  );

  const add = useCallback(
    (fileList: readonly File[] | FileList) => {
      const incoming = [...fileList];
      const accepted = incoming.filter((f) => matchesAccept(f));

      if (incoming.length && accepted.length === 0) {
        onError?.({
          code: "accept",
          message: "No files match the accepted types.",
        });

        return;
      }

      if (addFiles(accepted, maxFiles) < accepted.length) {
        onError?.({ code: "max_files", message: "Too many files. Some were not added." });
      }
    },
    [matchesAccept, maxFiles, onError, addFiles],
  );

  const openFileDialog = usingProvider
    ? controller.attachments.openFileDialog
    : openFileDialogLocal;

  // Let provider know about our hidden file input so external menus can call openFileDialog()
  useEffect(() => {
    if (!usingProvider) {
      return;
    }

    controller.registerFileInput(inputRef, () => inputRef.current?.click());
  }, [usingProvider, controller]);

  useAttachmentDrop(formRef, globalDrop, add);

  const handleChange: ChangeEventHandler<HTMLInputElement> = useCallback(
    (event) => {
      if (event.currentTarget.files) {
        add(event.currentTarget.files);
      }

      // Reset input value to allow selecting files that were previously removed
      event.currentTarget.value = "";
    },
    [add],
  );

  const attachmentsCtx = useMemo<AttachmentsContext>(
    () => ({
      add,
      clear: clearAttachments,
      fileInputRef: inputRef,
      files,
      openFileDialog,
      remove,
    }),
    [files, add, remove, clearAttachments, openFileDialog],
  );

  const submitForm = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();

      const form = event.currentTarget;

      const text = usingProvider
        ? controller.textInput.value
        : (() => {
            const formData = new FormData(form);

            const message = z.string().safeParse(formData.get("message"));

            return message.success ? message.data : "";
          })();

      // Reset form immediately after capturing text to avoid race condition
      // where user input during async blob conversion would be lost
      if (!usingProvider) {
        form.reset();
      }

      try {
        const convertedFiles: FileUIPart[] = await Promise.all(
          files.map(async ({ id: _id, ...item }) => {
            if (item.url?.startsWith("blob:")) {
              const dataUrl = await convertBlobUrlToDataUrl(item.url);

              // If conversion failed, keep the original blob URL
              return {
                ...item,
                url: dataUrl ?? item.url,
              };
            }

            return item;
          }),
        );

        await onSubmit({ files: convertedFiles, text }, event);
        clearAttachments();

        if (usingProvider) {
          controller.textInput.clear();
        }
      } catch {
        // Don't clear on error - user may want to retry
      }
    },
    [usingProvider, controller, files, onSubmit, clearAttachments],
  );

  const handleSubmit: FormEventHandler<HTMLFormElement> = useCallback(
    (event) => {
      void submitForm(event).catch(() => {
        console.error("Could not submit prompt input");
      });
    },
    [submitForm],
  );

  const inner = (
    <>
      <input
        accept={accept}
        aria-label="Upload files"
        className="hidden"
        multiple={multiple}
        onChange={handleChange}
        ref={inputRef}
        title="Upload files"
        type="file"
      />
      <form className={cn("w-full", className)} onSubmit={handleSubmit} ref={formRef} {...props}>
        <InputGroup className="overflow-hidden">{children}</InputGroup>
      </form>
    </>
  );

  return (
    <LocalAttachmentsContext.Provider value={attachmentsCtx}>
      {inner}
    </LocalAttachmentsContext.Provider>
  );
};

export const PromptInputBody = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("contents", className)} {...props} />
);

export type PromptInputTextareaProps = ComponentProps<typeof InputGroupTextarea>;

export const PromptInputTextarea = ({
  onChange,
  onKeyDown,
  className,
  placeholder = "What would you like to know?",
  ...props
}: PromptInputTextareaProps) => {
  const controller = useOptionalPromptInputController();
  const attachments = usePromptInputAttachments();
  const isComposing = useRef(false);

  const handleKeyDown: KeyboardEventHandler<HTMLTextAreaElement> = useCallback(
    (e) => {
      onKeyDown?.(e);

      if (e.defaultPrevented) {
        return;
      }

      if (e.key === "Enter") {
        if (isComposing.current || e.nativeEvent.isComposing) {
          return;
        }

        if (e.shiftKey) {
          return;
        }

        e.preventDefault();

        const { form } = e.currentTarget;

        // While a reply streams the button stops it, so Enter must not submit or clear the draft.
        const submitButton = form?.querySelector<HTMLButtonElement>("button[data-prompt-submit]");

        if (submitButton?.disabled || submitButton?.dataset.generating !== undefined) {
          return;
        }

        form?.requestSubmit();
      }

      // Remove last attachment when Backspace is pressed and textarea is empty
      if (e.key === "Backspace" && e.currentTarget.value === "" && attachments.files.length > 0) {
        e.preventDefault();
        const lastAttachment = attachments.files.at(-1);

        if (lastAttachment) {
          attachments.remove(lastAttachment.id);
        }
      }
    },
    [onKeyDown, attachments],
  );

  const handlePaste: ClipboardEventHandler<HTMLTextAreaElement> = useCallback(
    (event) => {
      const items = event.clipboardData?.items;

      if (!items) {
        return;
      }

      const files: File[] = [];

      for (const item of items) {
        if (item.kind === "file") {
          const file = item.getAsFile();

          if (file) {
            files.push(file);
          }
        }
      }

      if (files.length > 0) {
        event.preventDefault();
        attachments.add(files);
      }
    },
    [attachments],
  );

  const handleCompositionEnd = useCallback(() => {
    isComposing.current = false;
  }, []);

  const handleCompositionStart = useCallback(() => {
    isComposing.current = true;
  }, []);

  const controlledProps = controller
    ? {
        onChange: (e: ChangeEvent<HTMLTextAreaElement>) => {
          controller.textInput.setInput(e.currentTarget.value);
          onChange?.(e);
        },
        value: controller.textInput.value,
      }
    : {
        onChange,
      };

  return (
    <InputGroupTextarea
      className={cn("field-sizing-content max-h-48 min-h-16", className)}
      name="message"
      onCompositionEnd={handleCompositionEnd}
      onCompositionStart={handleCompositionStart}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      placeholder={placeholder}
      {...props}
      {...controlledProps}
    />
  );
};

export const PromptInputHeader = ({
  className,
  ...props
}: Readonly<Omit<ComponentProps<typeof InputGroupAddon>, "align">>) => (
  <InputGroupAddon
    align="block-end"
    className={cn("order-first flex-wrap gap-1", className)}
    {...props}
  />
);

export const PromptInputFooter = ({
  className,
  ...props
}: Readonly<Omit<ComponentProps<typeof InputGroupAddon>, "align">>) => (
  <InputGroupAddon
    align="block-end"
    className={cn("justify-between gap-1", className)}
    {...props}
  />
);

export const PromptInputTools = ({
  className,
  ...props
}: Readonly<HTMLAttributes<HTMLDivElement>>) => (
  <div className={cn("flex min-w-0 items-center gap-1", className)} {...props} />
);

export type PromptInputButtonProps = ComponentProps<typeof InputGroupButton>;

export const PromptInputButton = ({
  variant = "ghost",
  className,
  size,
  ...props
}: Readonly<PromptInputButtonProps>) => {
  const newSize = size ?? (Children.count(props.children) > 1 ? "sm" : "icon-sm");

  return (
    <InputGroupButton
      className={cn(className)}
      size={newSize}
      type="button"
      variant={variant}
      {...props}
    />
  );
};

export type PromptInputActionMenuTriggerProps = PromptInputButtonProps;

export const PromptInputActionMenuTrigger = ({
  className,
  children,
  ...props
}: Readonly<PromptInputActionMenuTriggerProps>) => (
  <DropdownMenuTrigger render={<PromptInputButton className={className} {...props} />}>
    {children ?? <PlusIcon className="size-4" />}
  </DropdownMenuTrigger>
);

export type PromptInputActionMenuContentProps = ComponentProps<typeof DropdownMenuContent>;

export const PromptInputActionMenuContent = ({
  className,
  ...props
}: PromptInputActionMenuContentProps) => (
  <DropdownMenuContent align="start" className={cn(className)} {...props} />
);

export type PromptInputSubmitProps = ComponentProps<typeof InputGroupButton> & {
  readonly status?: ChatStatus;
  readonly onStop?: () => void;
};

type PromptInputSubmitClickEvent = Parameters<
  NonNullable<ComponentProps<typeof InputGroupButton>["onClick"]>
>[0];

export const PromptInputSubmit = ({
  className,
  variant = "default",
  size = "icon-sm",
  status,
  onStop,
  onClick,
  children,
  ...props
}: Readonly<PromptInputSubmitProps>) => {
  const isGenerating = status === "submitted" || status === "streaming";

  let Icon = <CornerDownLeftIcon className="size-4" />;

  if (status === "submitted") {
    Icon = <Spinner />;
  } else if (status === "streaming") {
    Icon = <SquareIcon className="size-4" />;
  } else if (status === "error") {
    Icon = <XIcon className="size-4" />;
  }

  const handleClick = useCallback(
    (e: PromptInputSubmitClickEvent) => {
      if (isGenerating && onStop) {
        e.preventDefault();
        onStop();

        return;
      }

      onClick?.(e);
    },
    [isGenerating, onStop, onClick],
  );

  return (
    <InputGroupButton
      aria-label={isGenerating ? "Stop" : "Submit"}
      data-prompt-submit=""
      data-generating={isGenerating && onStop ? "" : undefined}
      className={cn(className)}
      onClick={handleClick}
      size={size}
      type={isGenerating && onStop ? "button" : "submit"}
      variant={variant}
      {...props}
    >
      {children ?? Icon}
    </InputGroupButton>
  );
};
