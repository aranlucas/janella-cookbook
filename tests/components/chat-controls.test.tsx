import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { toast } from "sonner";
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
} from "@/components/ai-elements/prompt-input";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { ToolOutput } from "@/components/ai-elements/tool";
import { handleChatError } from "@/components/chatbot/chat-errors";

// oxlint-disable-next-line anti-slop/no-module-mocking -- the toast is the only observable output of the error handler
vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("the chat shows the server's reason from the API error envelope", () => {
  const body = { success: false, error: { code: "UNAUTHORIZED", message: "Sign in again" } };
  handleChatError(new Error(JSON.stringify(body)));

  expect(toast.error).toHaveBeenCalledWith("Error", { description: "Sign in again" });
});

test("choosing 'Add recipe photo' opens the file picker", async () => {
  render(
    <PromptInput onSubmit={vi.fn()}>
      <DropdownMenu>
        <PromptInputActionMenuTrigger />
        <PromptInputActionMenuContent>
          <PromptInputActionAddAttachments label="Add recipe photo" />
        </PromptInputActionMenuContent>
      </DropdownMenu>
    </PromptInput>,
  );

  const picker = screen.getByLabelText("Upload files");
  const opened = vi.fn();
  picker.addEventListener("click", opened);

  const trigger = screen.getByRole("button");
  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  fireEvent.mouseDown(trigger, { button: 0 });
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("menuitem", { name: /Add recipe photo/ }));

  await waitFor(() => expect(opened).toHaveBeenCalledTimes(1));
});

test("a failed tool call shows its error without the 'could not be displayed' note", () => {
  render(<ToolOutput output={undefined} errorText="boom" />);

  expect(screen.getByText("boom")).toBeTruthy();
  expect(screen.queryByText("Result could not be displayed.")).toBeNull();
});
