import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { PromptInput, PromptInputProvider } from "@/components/ai-elements/prompt-input";
import { usePromptInputAttachments } from "@/components/ai-elements/prompt-input-context";

function AttachmentList() {
  const { files, remove } = usePromptInputAttachments();

  return (
    <ul>
      {files.map((file) => (
        <li key={file.id}>
          <button type="button" onClick={() => remove(file.id)}>
            {file.filename}
          </button>
        </li>
      ))}
    </ul>
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test.each(["local", "provider"])(
  "%s attachments release each accepted URL exactly once",
  (owner) => {
    const create = vi.fn((file: File) => `blob:${file.name}`);
    const release = vi.fn();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = create;
        static override revokeObjectURL = release;
      },
    );

    const onError = vi.fn();

    const input = (
      <PromptInput maxFiles={2} onError={onError} onSubmit={vi.fn()}>
        <AttachmentList />
      </PromptInput>
    );

    const { unmount } = render(
      <StrictMode>
        {owner === "provider" ? <PromptInputProvider>{input}</PromptInputProvider> : input}
      </StrictMode>,
    );

    const files = ["first", "second", "excess"].map((name) => new File(["photo"], name));
    fireEvent.change(screen.getByLabelText("Upload files"), { target: { files } });

    expect(create).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "excess" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "first" }));
    expect(release.mock.calls).toEqual([["blob:first"]]);
    unmount();
    expect(release.mock.calls).toEqual([["blob:first"], ["blob:second"]]);
  },
);
