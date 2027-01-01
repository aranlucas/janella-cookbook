import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { toast } from "sonner";

interface ChatMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly parts: readonly { readonly type: "text"; readonly text: string }[];
}

interface ChatState {
  status: string;
  error: Error | undefined;
  messages: ChatMessage[];
  readonly sendMessage: () => Promise<void>;
  readonly regenerate: () => Promise<void>;
  readonly stop: () => Promise<void>;
}

interface FakeVoiceInputProps {
  readonly onTranscript: (text: string) => void;
}

const chat = vi.hoisted((): ChatState => ({
  status: "ready",
  error: undefined,
  messages: [],
  sendMessage: vi.fn(() => Promise.resolve()),
  regenerate: vi.fn(() => Promise.resolve()),
  stop: vi.fn(() => Promise.resolve()),
}));

// oxlint-disable-next-line anti-slop/no-module-mocking -- useChat streams from a live endpoint, and the browser voice API is absent in jsdom
vi.mock("@ai-sdk/react", () => ({ useChat: () => chat }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- useChat streams from a live endpoint, and the browser voice API is absent in jsdom
vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

// oxlint-disable-next-line anti-slop/no-module-mocking -- useChat streams from a live endpoint, and the browser voice API is absent in jsdom
vi.mock("@/components/chatbot/voice-input", () => ({
  VoiceInput: ({ onTranscript }: FakeVoiceInputProps) => (
    <button type="button" onClick={() => onTranscript("rice")}>
      Dictate
    </button>
  ),
}));

const { ChatInterface } = await import("@/components/chatbot/chat-interface");

// jsdom has no ResizeObserver, and the chat's scroll container needs one.
class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  chat.status = "ready";
  chat.error = undefined;
  chat.messages = [];
  vi.stubGlobal("ResizeObserver", StubResizeObserver);
  URL.createObjectURL = () => "blob:photo";
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("a photo alone enables sending", async () => {
  render(<ChatInterface />);
  const send = await screen.findByRole("button", { name: "Submit" });
  expect(send).toHaveProperty("disabled", true);

  fireEvent.change(screen.getByLabelText("Upload files"), {
    target: { files: [new File(["photo"], "meal.png", { type: "image/png" })] },
  });

  await waitFor(() => expect(send).toHaveProperty("disabled", false));
});

test("while a reply streams the Stop button is enabled and stops it", async () => {
  chat.status = "streaming";
  render(<ChatInterface />);
  const stop = await screen.findByRole("button", { name: "Stop" });
  expect(stop).toHaveProperty("disabled", false);

  fireEvent.click(stop);

  expect(chat.stop).toHaveBeenCalledTimes(1);
  expect(chat.sendMessage).not.toHaveBeenCalled();
});

test("Try again regenerates the failed question without adding a second copy", async () => {
  chat.error = new Error("failed");
  chat.messages = [{ id: "m1", role: "user", parts: [{ type: "text", text: "Soup?" }] }];
  render(<ChatInterface />);

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

  expect(chat.regenerate).toHaveBeenCalledTimes(1);
  expect(chat.sendMessage).not.toHaveBeenCalled();
});

test("a photo taken with 'Take a photo' is attached to the message", async () => {
  render(<ChatInterface />);
  const picture = new File(["photo"], "camera.png", { type: "image/png" });

  // The camera is a detached file input. Answer its click as the device would.
  vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function answer(
    this: HTMLInputElement,
  ) {
    if (this.capture) {
      Object.defineProperty(this, "files", { value: [picture] });
      this.dispatchEvent(new Event("change"));
    }
  });

  const trigger = (await screen.findAllByRole("button")).find((button) =>
    button.hasAttribute("aria-haspopup"),
  );

  if (!trigger) {
    throw new Error("Menu trigger not found");
  }

  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  fireEvent.mouseDown(trigger, { button: 0 });
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("menuitem", { name: /Take a photo/ }));

  expect(await screen.findByRole("button", { name: "Remove" })).toBeTruthy();
});

test.each([
  ["chicken and", "chicken and rice"],
  ["chicken and ", "chicken and rice"],
  ["", "rice"],
])("dictating after typing '%s' keeps the words apart", async (typed, expected) => {
  render(<ChatInterface />);
  const box = await screen.findByRole<HTMLTextAreaElement>("textbox");
  fireEvent.change(box, { target: { value: typed } });
  fireEvent.click(screen.getByRole("button", { name: "Dictate" }));

  expect(box.value).toBe(expected);
});

test("a failed grocery sign-in shows its reason once and clears it from the address", async () => {
  window.history.replaceState(null, "", "/chat?auth_error=Access%20denied");
  render(<ChatInterface />);

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("Grocery sign-in failed", {
      description: "Access denied",
    }),
  );
  expect(window.location.search).toBe("");
});
