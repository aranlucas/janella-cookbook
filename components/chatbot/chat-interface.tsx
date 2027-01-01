"use client";

import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import Image from "next/image";
import {
  Attachment,
  AttachmentPreview,
  AttachmentRemove,
  Attachments,
} from "@/components/ai-elements/attachments";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool";
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { usePromptInputAttachments } from "@/components/ai-elements/prompt-input-context";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { Loader } from "@/components/ai-elements/loader";
import { VoiceInput } from "@/components/chatbot/voice-input";
import { MessageContextMenu } from "@/components/chatbot/message-context-menu";
import { quickActions } from "@/components/chatbot/quick-actions";
import { haptic } from "@/lib/haptics";
import { handleChatError } from "@/components/chatbot/chat-errors";
import { Camera, CookingPot, Flame, MapPin, MapPinOff, Leaf, UtensilsCrossed } from "lucide-react";
import { useCallback, useState, useEffect, useRef } from "react";
import { toast } from "sonner";

const cookingSuggestions = [
  {
    text: "What can I make with chicken and rice?",
    icon: <CookingPot className="size-3" />,
  },
  { text: "Quick 30-min dinner ideas", icon: <Flame className="size-3" /> },
  {
    text: "Healthy meal prep for the week",
    icon: <Leaf className="size-3" />,
  },
  {
    text: "Easy pasta recipes for beginners",
    icon: <UtensilsCrossed className="size-3" />,
  },
];

interface LocationData {
  latitude: number;
  longitude: number;
  accuracy: number;
}

interface RecipeContext {
  readonly slug: string;
  readonly title: string;
}

interface ChatInterfaceProps {
  readonly recipeContext?: RecipeContext;
}

const PromptInputAttachmentsDisplay = () => {
  const attachments = usePromptInputAttachments();

  if (attachments.files.length === 0) {
    return null;
  }

  return (
    <Attachments>
      {attachments.files.map((attachment) => (
        <Attachment
          data={attachment}
          key={attachment.id}
          onRemove={() => attachments.remove(attachment.id)}
        >
          <AttachmentPreview />
          <AttachmentRemove />
        </Attachment>
      ))}
    </Attachments>
  );
};

// Opens the camera and adds the picture to the message, the same as a chosen file.
function TakePhotoMenuItem() {
  const attachments = usePromptInputAttachments();

  const handleCameraCapture = useCallback(() => {
    haptic("light");
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.capture = "environment";
    input.addEventListener(
      "change",
      () => {
        if (input.files && input.files.length > 0) {
          attachments.add(input.files);
        }
      },
      { once: true },
    );

    input.click();
  }, [attachments]);

  return (
    <DropdownMenuItem onClick={handleCameraCapture}>
      <Camera className="me-2 size-4" />
      Take a photo
    </DropdownMenuItem>
  );
}

// A photo alone is a message. While a reply streams, the button stops it.
interface ChatSubmitProps {
  readonly hasText: boolean;
  readonly isLoading: boolean;
  readonly status: ReturnType<typeof useChat>["status"];
  readonly onStop: () => void;
}

function ChatSubmit({ hasText, isLoading, status, onStop }: ChatSubmitProps) {
  const { files } = usePromptInputAttachments();

  return (
    <PromptInputSubmit
      disabled={!isLoading && !hasText && files.length === 0}
      status={status}
      onStop={onStop}
      className="bg-linear-to-br from-primary to-primary/85 text-white shadow-sm transition hover:from-primary/95 hover:to-primary/80 hover:shadow-md disabled:from-muted disabled:to-muted disabled:text-foreground/30 disabled:shadow-none"
    />
  );
}

function useChatLocation() {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);

  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");

      return;
    }

    setLocationLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const locationData: LocationData = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };

        setLocation(locationData);
        setLocationLoading(false);
        toast.success("Location enabled", {
          description: "Your location will be shared with the AI for better recommendations",
        });
      },
      (geoError) => {
        setLocationLoading(false);

        switch (geoError.code) {
          case geoError.PERMISSION_DENIED:
            toast.error("Location permission denied", {
              description: "Please enable location access in your browser settings",
            });
            break;
          case geoError.POSITION_UNAVAILABLE:
            toast.error("Location unavailable", {
              description: "Unable to determine your location",
            });
            break;
          case geoError.TIMEOUT:
            toast.error("Location request timed out", {
              description: "Please try again",
            });
            break;
          default:
            toast.error("Failed to get location");
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000, // Cache location for 5 minutes
      },
    );
  }, []);

  const toggleLocation = useCallback(() => {
    if (location) {
      setLocation(null);
      toast.info("Location disabled");
    } else {
      requestLocation();
    }
  }, [location, requestLocation]);

  return { location, locationLoading, toggleLocation };
}

interface ChatConversationProps {
  readonly messages: ReturnType<typeof useChat>["messages"];
  readonly retry: () => void;
  readonly isLoading: boolean;
  readonly error?: Error;
}

function ChatConversation({ messages, retry, isLoading, error }: ChatConversationProps) {
  return (
    <Conversation className="relative z-10 flex-1 bg-transparent">
      <ConversationContent className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6 md:pbs-8">
        {messages.length === 0 ? (
          <div className="flex h-full min-h-10vh flex-col justify-center gap-3 px-1">
            <h1 className="font-display text-4xl leading-display font-semibold text-foreground sm:text-5xl">
              What should we cook?
            </h1>
            <p className="max-w-lg text-lg leading-relaxed text-muted-foreground">
              Ask for recipes, substitutions, meal prep ideas, or help with what&apos;s in your
              fridge. Start with a prompt below or type your own.
            </p>
          </div>
        ) : (
          <>
            {messages.map(({ id, role, parts }) => {
              const textContent = parts
                .filter((part) => part.type === "text")
                .map((part) => part.text)
                .join("\n");

              return (
                <MessageContextMenu key={id} messageContent={textContent}>
                  <Message
                    from={role}
                    className={role === "user" ? "max-w-chat-user" : "max-w-chat-assistant"}
                  >
                    <MessageContent
                      className={
                        role === "user"
                          ? "rounded-3xl bg-linear-to-br from-primary to-primary/92 px-4 py-3 text-white shadow-sm shadow-primary/20"
                          : "rounded-3xl border border-border/55 bg-popover px-4 py-3 text-foreground shadow-bubble"
                      }
                    >
                      {parts
                        .map((part, i) => ({ part, key: `${id}-part-${i}` }))
                        .map(({ part, key }) => {
                          switch (part.type) {
                            case "dynamic-tool":
                              return (
                                <Tool key={key}>
                                  <ToolHeader state={part.state} toolName={part.toolName} />
                                  <ToolContent>
                                    <ToolInput input={part.input} />
                                    {(part.state === "output-available" ||
                                      part.state === "output-error") && (
                                      <ToolOutput output={part.output} errorText={part.errorText} />
                                    )}
                                  </ToolContent>
                                </Tool>
                              );
                            case "text":
                              return (
                                <MessageResponse
                                  key={key}
                                  className={
                                    role === "user"
                                      ? "text-white [&_*]:text-white"
                                      : "text-foreground/95 [&_*]:text-foreground/95"
                                  }
                                >
                                  {part.text}
                                </MessageResponse>
                              );
                            case "file":
                              return (
                                <Image
                                  key={key}
                                  alt="Uploaded image"
                                  className="max-h-48 rounded-xl object-cover shadow-sm"
                                  height={512}
                                  src={part.url}
                                  unoptimized
                                  width={512}
                                />
                              );
                            case "custom":
                            case "reasoning":
                            case "reasoning-file":
                            case "source-document":
                            case "source-url":
                            case "step-start":
                            case "steering-message":
                              return null;
                          }

                          return null;
                        })}
                    </MessageContent>
                  </Message>
                </MessageContextMenu>
              );
            })}
            {isLoading && messages.at(-1)?.role === "user" && (
              <Message from="assistant" className="max-w-chat-assistant">
                <MessageContent className="rounded-3xl border border-border/55 bg-popover px-4 py-3 shadow-bubble">
                  <div className="flex items-center gap-3 py-2">
                    <div className="flex gap-1">
                      <span
                        className="chat-typing-dot size-2 rounded-full bg-primary/85"
                        style={{ animationDelay: "0ms" }}
                      />
                      <span
                        className="chat-typing-dot size-2 rounded-full bg-primary/85"
                        style={{ animationDelay: "150ms" }}
                      />
                      <span
                        className="chat-typing-dot size-2 rounded-full bg-primary/85"
                        style={{ animationDelay: "300ms" }}
                      />
                    </div>
                    <span className="text-sm font-medium text-foreground/75 italic">
                      Cooking up a response...
                    </span>
                  </div>
                </MessageContent>
              </Message>
            )}
            {error && !isLoading && messages.at(-1)?.role === "user" && (
              <Message from="assistant">
                <MessageContent className="border border-red-200/60 bg-red-50/80 ring-1 ring-red-100">
                  <div className="flex flex-col gap-3 py-2">
                    <div className="flex items-center gap-2 text-red-600">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="size-5"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path
                          fillRule="evenodd"
                          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                          clipRule="evenodd"
                        />
                      </svg>
                      <span className="text-sm font-medium">Oops, something went wrong</span>
                    </div>
                    <p className="text-sm text-red-600/80">
                      The kitchen had a little mishap. Let&apos;s try that again!
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        haptic("light");
                        retry();
                      }}
                      className="self-start rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-primary/90 hover:shadow active:scale-98"
                    >
                      Try again
                    </button>
                  </div>
                </MessageContent>
              </Message>
            )}
          </>
        )}
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>
  );
}

export function ChatInterface({ recipeContext }: ChatInterfaceProps) {
  const { location, locationLoading, toggleLocation } = useChatLocation();
  const [text, setText] = useState<string>("");
  const [layout, setLayout] = useState<"mobile" | "desktop" | null>(null);
  const hasInitializedRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const checkMobile = () => {
      setLayout(window.innerWidth < 768 || "ontouchstart" in window ? "mobile" : "desktop");
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);

    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Handle mobile keyboard - adjust viewport when keyboard opens
  useEffect(() => {
    const viewport = window.visualViewport;

    if (layout !== "mobile" || !viewport) {
      return () => {};
    }

    let timeout: number | undefined;

    const handleResize = () => {
      window.clearTimeout(timeout);

      if (document.activeElement === inputRef.current) {
        timeout = window.setTimeout(() => {
          inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 100);
      }
    };

    viewport.addEventListener("resize", handleResize);

    return () => {
      viewport.removeEventListener("resize", handleResize);
      window.clearTimeout(timeout);
    };
  }, [layout]);

  const {
    messages,
    sendMessage: sendChatMessage,
    regenerate,
    stop,
    status,
    error,
  } = useChat({
    onError: handleChatError,
  });

  const sendMessage: typeof sendChatMessage = useCallback(
    (message, options) => {
      if (location) {
        return sendChatMessage(message, {
          ...options,
          body: { ...options?.body, location },
        });
      }

      return sendChatMessage(message, options);
    },
    [sendChatMessage, location],
  );

  // Ask again from the question that already failed, so the conversation keeps one copy of it.
  const retry = useCallback(() => {
    regenerate(location ? { body: { location } } : undefined).catch(() => {});
  }, [regenerate, location]);

  const isLoading = status === "streaming" || status === "submitted";

  // The grocery sign-in callback redirects here with auth_error when sign-in fails or is denied.
  useEffect(() => {
    const url = new URL(window.location.href);
    const reason = url.searchParams.get("auth_error");

    if (reason) {
      toast.error("Grocery sign-in failed", { description: reason });
      url.searchParams.delete("auth_error");
      window.history.replaceState(null, "", url);
    }
  }, []);

  // Auto-send initial message when recipe context is provided
  useEffect(() => {
    if (recipeContext && !hasInitializedRef.current && messages.length === 0) {
      hasInitializedRef.current = true;
      const initialMessage = `I'd like to chat about the recipe "${recipeContext.title}". Can you help me with cooking tips, ingredient substitutions, or ordering the ingredients?`;
      sendMessage({
        role: "user",
        parts: [{ type: "text", text: initialMessage }],
      }).catch(() => {});
    }
  }, [recipeContext, messages.length, sendMessage]);

  const handleSubmit = (message: PromptInputMessage) => {
    const hasText = Boolean(message.text?.trim());
    const hasFiles = message.files && message.files.length > 0;

    if ((!hasText && !hasFiles) || isLoading) {
      return;
    }

    const parts: UIMessage["parts"] = [];

    if (message.text?.trim()) {
      parts.push({ type: "text", text: message.text });
    }

    if (hasFiles) {
      for (const file of message.files) {
        if (file.url && file.mediaType) {
          parts.push({
            type: "file",
            url: file.url,
            mediaType: file.mediaType,
          });
        }
      }
    }

    sendMessage({
      role: "user",
      parts,
    }).catch(() => {});
    setText("");
  };

  const handleVoiceTranscript = useCallback((transcript: string) => {
    // Speech starts without a space, so it would run into the last typed word.
    setText((prev) =>
      /\S$/.test(prev) && /^\S/.test(transcript) ? `${prev} ${transcript}` : prev + transcript,
    );
    haptic("success");
  }, []);

  const handleQuickAction = useCallback(
    (prompt: string) => {
      if (isLoading) {
        return;
      }

      haptic("light");

      sendMessage({
        role: "user",
        parts: [{ type: "text", text: prompt }],
      }).catch(() => {});
    },
    [isLoading, sendMessage],
  );

  return (
    <div className="chat-container relative flex size-full flex-col overflow-hidden bg-transparent">
      <ChatConversation messages={messages} isLoading={isLoading} error={error} retry={retry} />

      <div className="sticky inset-be-0 z-10 shrink-0 bg-linear-to-t from-background via-background/96 to-transparent pbs-2 pbe-3">
        <div className="mx-auto grid w-full max-w-3xl gap-3 px-3 md:px-4">
          {messages.length === 0 && (
            <>
              <div className="hidden grid-cols-2 gap-2 md:grid">
                {cookingSuggestions.map((suggestion) => (
                  <Suggestion
                    key={suggestion.text}
                    onClick={() => handleQuickAction(suggestion.text)}
                    suggestion={suggestion.text}
                    variant="ghost"
                    className="group/chip h-11 w-full justify-start gap-2 bg-popover text-foreground/95 shadow-chip outline-1 outline-muted/35 transition-colors hover:bg-secondary/45 hover:text-primary hover:outline-primary/35"
                  >
                    <span className="text-foreground/65 transition-colors group-hover/chip:text-primary">
                      {suggestion.icon}
                    </span>
                    {suggestion.text}
                  </Suggestion>
                ))}
              </div>
              <Suggestions className="pbe-1 md:hidden">
                {cookingSuggestions.map((suggestion) => (
                  <Suggestion
                    key={suggestion.text}
                    onClick={() => handleQuickAction(suggestion.text)}
                    suggestion={suggestion.text}
                    variant="ghost"
                    className="group/chip gap-1.5 bg-popover text-foreground/95 shadow-chip-strong outline-1 outline-muted/35 transition-colors hover:bg-secondary/45 hover:text-primary hover:outline-primary/35"
                  >
                    <span className="text-foreground/65 transition-colors group-hover/chip:text-primary">
                      {suggestion.icon}
                    </span>
                    {suggestion.text}
                  </Suggestion>
                ))}
              </Suggestions>
            </>
          )}

          <PromptInput
            inert={layout === null}
            globalDrop
            multiple
            accept="image/*"
            onSubmit={handleSubmit}
            className="overflow-hidden rounded-3xl bg-popover shadow-composer outline-1 outline-muted/35 transition focus-within:shadow-composer-focus focus-within:outline-primary/45 [&_[data-slot=input-group]]:border-0 [&_[data-slot=input-group]]:bg-transparent [&_[data-slot=input-group]]:shadow-none [&_[data-slot=input-group]]:ring-0"
          >
            <PromptInputHeader>
              <PromptInputAttachmentsDisplay />
            </PromptInputHeader>
            <PromptInputBody>
              <PromptInputTextarea
                ref={inputRef}
                onChange={(event) => setText(event.target.value)}
                value={text}
                placeholder={
                  location !== null
                    ? "Ask me anything... (location enabled)"
                    : "What shall we cook today?"
                }
                className="min-h-12 text-foreground placeholder:text-foreground/65"
              />
            </PromptInputBody>
            <PromptInputFooter>
              <PromptInputTools>
                <DropdownMenu>
                  <PromptInputActionMenuTrigger className="size-8 rounded-xl bg-background/70 text-foreground/70 transition-colors hover:bg-secondary/45 hover:text-primary" />
                  <PromptInputActionMenuContent className="w-56">
                    <PromptInputActionAddAttachments label="Add recipe photo" />
                    <TakePhotoMenuItem />
                    <DropdownMenuSeparator />
                    {quickActions.map((action) => (
                      <DropdownMenuItem
                        key={action.id}
                        onClick={() => handleQuickAction(action.prompt)}
                        disabled={isLoading}
                      >
                        <span className="me-2">{action.icon}</span>
                        {action.label}
                      </DropdownMenuItem>
                    ))}
                  </PromptInputActionMenuContent>
                </DropdownMenu>

                <VoiceInput
                  onTranscript={handleVoiceTranscript}
                  disabled={isLoading}
                  className="text-foreground/70 hover:bg-background/80 hover:text-foreground"
                />

                <PromptInputButton
                  onClick={toggleLocation}
                  disabled={locationLoading}
                  variant={location !== null ? "default" : "ghost"}
                  className={
                    location !== null
                      ? "bg-accent text-white hover:bg-accent/90"
                      : "text-foreground/65 hover:bg-background hover:text-accent"
                  }
                >
                  {locationLoading ? (
                    <Loader className="size-4" />
                  ) : location !== null ? (
                    <MapPin className="size-4" />
                  ) : (
                    <MapPinOff className="size-4" />
                  )}
                  <span className="sr-only">
                    {location !== null ? "Disable location" : "Enable location"}
                  </span>
                </PromptInputButton>
              </PromptInputTools>
              <ChatSubmit
                hasText={text.trim().length > 0}
                isLoading={isLoading}
                status={status}
                onStop={() => {
                  stop().catch(() => {});
                }}
              />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </div>
  );
}
